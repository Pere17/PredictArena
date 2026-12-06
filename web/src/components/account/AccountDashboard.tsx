"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PLANS, formatNaira } from "@/data/plans";
import { logOut, refreshAccount, useAccount } from "@/lib/account";
import { useApp } from "../AppState";
import { useData } from "../DataContext";
import { TeamBadge } from "../ui/primitives";
import { CheckIcon, CrownIcon, LogOutIcon, ShieldIcon, UserIcon, XIcon } from "../ui/Icons";
import { FavouriteTeamDialog } from "./FavouriteTeamDialog";
import { findTeam, teamGroups } from "./teams";

interface Payment { reference: string; amount: number; currency: string; status: "pending" | "success" | "failed"; created: string; verified: string | null }
type Verify = { state: "idle" } | { state: "checking" } | { state: "success" | "failed" | "pending" } | { state: "error"; message: string };

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : "—");

function PaymentBanner({ v, onRetry }: { v: Verify; onRetry: () => void }) {
  if (v.state === "idle") return null;
  const base = "mb-6 flex flex-wrap items-center gap-3 rounded-2xl border px-5 py-4 text-sm";
  if (v.state === "checking")
    return <div role="status" className={`${base} border-blue/30 bg-blue/10 text-ink-2`}><span className="h-5 w-5 animate-spin rounded-full border-2 border-line-strong border-t-blue" aria-hidden />Confirming your payment with Paystack…</div>;
  if (v.state === "success")
    return (
      <div role="status" className={`${base} border-green/40 bg-green/10`}>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-green/20 text-green-ink"><CheckIcon size={16} /></span>
        <span className="flex-1"><b className="text-ink">Payment confirmed. Your plan is active.</b> <span className="text-ink-2">Every prediction in all four sports is now open.</span></span>
        <Link href="/#predictions" className="rounded-xl bg-green px-4 py-2 text-sm font-bold text-on-accent">Explore predictions</Link>
      </div>
    );
  if (v.state === "pending")
    return (
      <div role="status" className={`${base} border-gold/40 bg-gold/10 text-ink-2`}>
        <span className="flex-1"><b className="text-ink">Payment not completed yet.</b> If you closed the Paystack page, you can start again; you have not been charged.</span>
        <button onClick={onRetry} className="rounded-xl border border-line-strong px-4 py-2 font-semibold text-ink">Check again</button>
      </div>
    );
  return (
    <div role="alert" className={`${base} border-red/40 bg-red/10 text-ink-2`}>
      <span className="grid h-8 w-8 place-items-center rounded-full bg-red/20 text-red"><XIcon size={16} /></span>
      <span className="flex-1"><b className="text-ink">{v.state === "failed" ? "The payment did not go through." : "We couldn't confirm the payment."}</b> {v.state === "error" ? v.message : "No money was taken. You can try again."}</span>
      {v.state === "error" && <button onClick={onRetry} className="rounded-xl border border-line-strong px-4 py-2 font-semibold text-ink">Try again</button>}
    </div>
  );
}

/** Profile row: the member's favourite team, with a button to change it. */
function FavouriteTeamRow() {
  const acc = useAccount();
  const { feed } = useData();
  const [open, setOpen] = useState(false);
  const team = useMemo(() => findTeam(teamGroups(feed), acc.user?.favourite ?? null), [feed, acc.user?.favourite]);
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted">Favourite team</dt>
      <dd className="flex min-w-0 items-center gap-2">
        {team && <TeamBadge short={team.short} color={team.color} logo={team.logo} size={20} />}
        <span className="truncate font-medium text-ink">{team ? team.label : "None yet"}</span>
        <button type="button" onClick={() => setOpen(true)} className="shrink-0 text-xs font-semibold text-blue-ink hover:underline">{team ? "Change" : "Pick"}<span className="sr-only"> favourite team</span></button>
        <FavouriteTeamDialog open={open} onClose={() => setOpen(false)} />
      </dd>
    </div>
  );
}

export function AccountDashboard() {
  const acc = useAccount();
  const { openCheckout } = useApp();
  const [payments, setPayments] = useState<Payment[] | null>(null);
  // Paystack sends members back to /account?reference=pa_...
  const [reference] = useState(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("reference")));
  const [verify, setVerify] = useState<Verify>(() => (reference ? { state: "checking" } : { state: "idle" }));

  const loadPayments = useCallback(async () => {
    const r = await fetch("/api/account", { cache: "no-store" });
    if (r.ok) setPayments(((await r.json()) as { payments: Payment[] }).payments);
  }, []);

  const runVerify = useCallback(async (reference: string) => {
    try {
      const r = await fetch(`/api/checkout/verify?reference=${encodeURIComponent(reference)}`, { method: "POST" });
      const d = (await r.json().catch(() => ({}))) as { status?: "success" | "failed" | "pending"; error?: string };
      if (!r.ok || !d.status) setVerify({ state: "error", message: d.error ?? "Please try again in a moment." });
      else setVerify({ state: d.status });
      await refreshAccount();
      await loadPayments();
    } catch {
      setVerify({ state: "error", message: "Please check your connection and try again." });
    }
  }, [loadPayments]);

  useEffect(() => {
    if (acc.status !== "user") return;
    if (reference) {
      window.history.replaceState(null, "", "/account");
      queueMicrotask(() => void runVerify(reference));
    } else queueMicrotask(() => void loadPayments());
  }, [acc.status, reference, runVerify, loadPayments]);

  if (acc.status === "loading") {
    return <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6"><div className="skeleton h-10 w-60 rounded-lg" /><div className="mt-8 grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-40 rounded-2xl" />)}</div></div>;
  }
  if (!acc.user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center sm:px-6">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted"><UserIcon size={26} /></span>
        <h1 className="mt-5 font-display text-2xl font-bold text-ink">Log in to see your account</h1>
        <p className="mt-2 text-sm text-muted">{reference ? "Log in with the account you paid with and we'll confirm your payment." : "Your plan, today's predictions and payments live here."}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href={`/login?next=${encodeURIComponent(reference ? `/account?reference=${reference}` : "/account")}`} className="rounded-xl bg-green px-5 py-2.5 text-sm font-bold text-on-accent">Log in</Link>
          <Link href="/signup?next=/account" className="rounded-xl border border-line-strong px-5 py-2.5 text-sm font-semibold text-ink">Create account</Link>
        </div>
      </div>
    );
  }

  const u = acc.user;
  const plan = PLANS.find((p) => p.id === (u.premium ? u.plan : "free"))!;
  const left = Math.max(0, u.limit - u.used);
  const usedPct = u.limit ? Math.min(100, (u.used / u.limit) * 100) : 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:py-16">
      <PaymentBanner v={verify} onRetry={() => { if (reference) { setVerify({ state: "checking" }); void runVerify(reference); } else void loadPayments(); }} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">My account</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink">Hi, {u.username}</h1>
        </div>
        <button onClick={async () => { await logOut(); window.location.assign(new URL("/", window.location.origin)); }} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong px-4 text-sm font-semibold text-ink hover:border-ink-2"><LogOutIcon size={15} />Log out</button>
      </div>

      {u.admin && (
        <Link href="/admin" className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-blue/30 bg-blue/[0.08] px-5 py-4 hover:border-blue/60">
          <span className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-blue/20 text-blue-ink"><ShieldIcon size={18} /></span><span><b className="block text-ink">Admin dashboard</b><span className="text-sm text-muted">Members, payments, data health and the admin log</span></span></span>
          <span className="text-sm font-semibold text-blue-ink">Open →</span>
        </Link>
      )}
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {/* Plan */}
        <section aria-labelledby="plan-h" className={`rounded-2xl border p-5 ${u.premium ? "border-gold/50 bg-gradient-to-b from-gold/[0.10] to-surface" : "border-line bg-surface"}`}>
          <h2 id="plan-h" className="text-xs font-semibold uppercase tracking-wider text-muted">Plan</h2>
          <p className={`mt-2 flex items-center gap-2 font-display text-2xl font-bold ${u.premium ? "gold-text" : "text-ink"}`}>{u.premium && <CrownIcon size={20} className="text-gold-ink" />}{plan.name}</p>
          {u.premium ? (
            <dl className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-muted">Billing</dt><dd className="capitalize text-ink-2">{u.billing}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Paid on</dt><dd className="text-ink-2">{fmtDate(u.since)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Period ends</dt><dd className="text-ink-2">{fmtDate(u.until)}</dd></div>
            </dl>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted">3 football predictions a day. Pro opens every sport and market.</p>
              <button onClick={() => openCheckout("pro")} className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#F8DC8A] via-[#F2C14E] to-[#D79A1D] px-4 text-sm font-bold text-[#2A1C00]"><CrownIcon size={15} />Go Pro · {formatNaira(PLANS[1].monthly)}/mo</button>
            </>
          )}
          {u.premium && u.plan !== "premium" && <button onClick={() => openCheckout("premium")} className="mt-4 text-sm font-semibold text-blue-ink hover:underline">Upgrade to Premium →</button>}
        </section>

        {/* Today */}
        <section aria-labelledby="today-h" className="rounded-2xl border border-line bg-surface p-5">
          <h2 id="today-h" className="text-xs font-semibold uppercase tracking-wider text-muted">Today&apos;s predictions</h2>
          {u.premium ? (
            <>
              <p className="mt-2 font-display text-2xl font-bold text-ink">Unlimited</p>
              <p className="mt-2 text-sm text-muted">Every prediction is open for you, in all four sports.</p>
            </>
          ) : (
            <>
              <p className="mt-2 font-display text-2xl font-bold text-ink"><span className="tnum">{left}</span> <span className="text-base font-medium text-muted">of {u.limit} left</span></p>
              <div className="mt-3 h-2 rounded-full bg-line" role="progressbar" aria-label="Free predictions used today" aria-valuemin={0} aria-valuemax={u.limit} aria-valuenow={u.used}>
                <div className="h-full rounded-full bg-gold" style={{ width: `${usedPct}%` }} />
              </div>
              <p className="mt-2 text-xs text-muted">Resets at midnight UTC. Shared with the PredictArena app.</p>
            </>
          )}
          <Link href="/#predictions" className="mt-4 inline-block text-sm font-semibold text-blue-ink hover:underline">Open predictions →</Link>
        </section>

        {/* Profile */}
        <section aria-labelledby="profile-h" className="rounded-2xl border border-line bg-surface p-5">
          <h2 id="profile-h" className="text-xs font-semibold uppercase tracking-wider text-muted">Profile</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-muted">Username</dt><dd className="font-medium text-ink">{u.username}</dd></div>
            <FavouriteTeamRow />
            <div className="flex justify-between gap-2"><dt className="text-muted">Role</dt><dd className="text-ink-2">{u.admin ? "Admin" : "Member"}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">Email</dt><dd className="text-ink-2">Not needed</dd></div>
          </dl>
          <p className="mt-3 text-xs text-muted">The same log-in works in the PredictArena app.</p>
        </section>
      </div>

      {/* Payments */}
      <section aria-labelledby="pay-h" className="mt-6 rounded-2xl border border-line bg-surface p-5">
        <h2 id="pay-h" className="font-display text-lg font-semibold text-ink">Payments</h2>
        {payments === null ? (
          <div className="mt-4 space-y-2">{[0, 1].map((i) => <div key={i} className="skeleton h-10 rounded-lg" />)}</div>
        ) : payments.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No payments yet.</p>
        ) : (
          <div className="-mx-1 mt-3 overflow-x-auto px-1">
            <table className="w-full text-sm">
              <caption className="sr-only">Your payments</caption>
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted"><th className="py-2 font-semibold">Date</th><th className="hidden py-2 font-semibold sm:table-cell">Reference</th><th className="py-2 text-right font-semibold">Amount</th><th className="py-2 text-right font-semibold">Status</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.reference} className="border-t border-line">
                    <td className="py-2.5 text-ink-2">{fmtDate(p.created)}</td>
                    <td className="hidden py-2.5 font-mono text-xs text-muted sm:table-cell">{p.reference.slice(0, 14)}…</td>
                    <td className="tnum py-2.5 text-right text-ink">{formatNaira(p.amount)}</td>
                    <td className="py-2.5 text-right">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.status === "success" ? "bg-green/15 text-green-ink" : p.status === "failed" ? "bg-red/15 text-red" : "bg-surface-2 text-muted"}`}>
                        {p.status === "success" ? "Paid" : p.status === "failed" ? "Failed" : "Not completed"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-muted">Payments are processed by Paystack. PredictArena never sees or stores card details.</p>
      </section>
    </div>
  );
}
