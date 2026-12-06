import "server-only";
import { env } from "./env";
import { randomUUID } from "node:crypto";
import { CURRENCY, chargeKobo, planFromKobo } from "@/data/plans";
import type { Billing, PlanId } from "@/components/AppState";
import { AuthError, insert, select, update, type Tokens } from "./supabase";

/**
 * Paystack checkout, same flow as src/accounts/payments.py:
 *  1. initialize(): log a 'pending' payment, ask Paystack for its hosted checkout page.
 *  2. The member pays on Paystack's page. Card details never touch this server.
 *  3. verify(reference): ask Paystack directly whether that payment succeeded for the
 *     right amount and currency; only then mark the member Premium. Safe to repeat.
 *
 * Paystack needs an email per payment: we send one made from the random reference
 * (pa_xxx@example.com cannot receive mail), so Paystack never learns who the member is.
 */
const PAYSTACK = "https://api.paystack.co";

function secretKey(): string {
  const key = env("PAYSTACK_TEST_SECRET_KEY");
  // Safety rule kept from the Python app: this project never runs with a live key.
  if (!key || !key.startsWith("sk_test_")) throw new AuthError("Payments are not available right now.", 503);
  return key;
}

async function paystack<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${PAYSTACK}${path}`, {
      method, cache: "no-store", signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Bearer ${secretKey()}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new AuthError("Could not reach Paystack. Try again in a moment.", 503);
  }
  const json = (await r.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
  if (!r.ok || !json.status || !json.data) throw new AuthError("Paystack could not process this request. Please try again.", 502);
  return json.data;
}

export interface PaymentRow { reference: string; user_id: string; amount_kobo: number; currency: string; status: "pending" | "success" | "failed"; created_at: string; verified_at: string | null }

export async function initialize(t: Tokens, plan: PlanId, billing: Billing, origin: string): Promise<{ reference: string; url: string }> {
  const amount = chargeKobo(plan, billing);
  if (!amount) throw new AuthError("Choose Pro or Premium to continue.");
  const reference = `pa_${randomUUID().replace(/-/g, "")}`;
  await insert("payments", { reference, user_id: t.userId, amount_kobo: amount, currency: CURRENCY });
  const data = await paystack<{ authorization_url: string }>("POST", "/transaction/initialize", {
    email: `${reference}@example.com`, amount, currency: CURRENCY, reference,
    callback_url: `${origin}/account`,
    metadata: { purpose: `PredictArena ${plan} (${billing})` },
  });
  return { reference, url: data.authorization_url };
}

export type VerifyResult = "success" | "failed" | "pending";

export async function verify(t: Tokens, reference: string): Promise<VerifyResult> {
  if (!/^pa_[a-f0-9]{32}$/.test(reference)) throw new AuthError("We don't recognise this payment reference.");
  const rows = await select<PaymentRow>("payments", `select=*&reference=eq.${reference}`);
  const payment = rows[0];
  if (!payment || payment.user_id !== t.userId) throw new AuthError("We don't recognise this payment reference.", 404);
  if (payment.status === "success") return "success"; // already processed: never twice

  const data = await paystack<{ status: string; reference: string; amount: number; currency: string }>("GET", `/transaction/verify/${reference}`);
  const now = new Date().toISOString();
  if (data.status === "success") {
    const right = data.reference === reference && Number(data.amount) === payment.amount_kobo && data.currency === payment.currency;
    if (!right) {
      await update("payments", `reference=eq.${reference}`, { status: "failed", verified_at: now });
      throw new AuthError("The payment did not match the price, so it was not applied. Please contact support.");
    }
    await update("payments", `reference=eq.${reference}`, { status: "success", verified_at: now });
    await update("profiles", `id=eq.${payment.user_id}`, { is_premium: true });
    return "success";
  }
  if (data.status === "failed" || data.status === "reversed") {
    await update("payments", `reference=eq.${reference}`, { status: "failed", verified_at: now });
    return "failed";
  }
  return "pending"; // abandoned or still in progress
}

export async function paymentsFor(t: Tokens): Promise<PaymentRow[]> {
  return select<PaymentRow>("payments", `select=*&user_id=eq.${t.userId}&order=created_at.desc&limit=20`);
}

/** The plan a member is on: Premium status from the shared profile, tier from their latest payment. */
export function planOf(premium: boolean, payments: PaymentRow[]) {
  if (!premium) return { plan: "free" as PlanId, billing: "monthly" as Billing, since: null as string | null, until: null as string | null };
  const last = payments.find((p) => p.status === "success");
  if (!last) return { plan: "premium" as PlanId, billing: "monthly" as Billing, since: null, until: null };
  const { plan, billing } = planFromKobo(last.amount_kobo);
  const since = last.verified_at ?? last.created_at;
  const until = new Date(Date.parse(since) + (billing === "yearly" ? 365 : 30) * 864e5).toISOString();
  return { plan, billing, since, until };
}
