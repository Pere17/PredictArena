import { CURRENCY } from "@/data/plans";
import { accountInfo } from "@/lib/server/account";
import { handle, json } from "@/lib/server/http";
import { paymentsFor } from "@/lib/server/paystack";
import { getSession } from "@/lib/server/session";

/** Account dashboard data: profile, plan, usage and payment history. */
export async function GET() {
  return handle(async () => {
    const t = await getSession();
    if (!t) return json({ user: null }, 401);
    const [info, payments] = await Promise.all([accountInfo(t), paymentsFor(t).catch(() => [])]);
    return json({
      user: info,
      payments: payments.map((p) => ({ reference: p.reference, amount: p.amount_kobo / 100, currency: p.currency || CURRENCY, status: p.status, created: p.created_at, verified: p.verified_at })),
    });
  });
}
