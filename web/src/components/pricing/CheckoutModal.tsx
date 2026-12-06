"use client";

import { useEffect, useRef, useState } from "react";
import { PLANS, chargeKobo, formatNaira } from "@/data/plans";
import { useEntitlements } from "@/lib/entitlements";
import { useApp, scrollToId, type PlanId } from "../AppState";
import { AuthForm } from "../auth/AuthForm";
import { CheckIcon, ChevronLeft, CloseIcon, CrownIcon, LockIcon, ShieldIcon } from "../ui/Icons";

/**
 * Checkout: plan -> account (if logged out) -> review -> Paystack.
 * Payment happens on Paystack's hosted page; card details never reach PredictArena.
 * Paystack sends the member back to /account, where the payment is verified on the
 * server before Premium is switched on.
 */
type Step = "plan" | "account" | "review" | "redirecting" | "done";

function Stepper({ step, free, needsAccount }: { step: Step; free: boolean; needsAccount: boolean }) {
  const steps = free ? ["Plan", "Account"] : needsAccount ? ["Plan", "Account", "Payment"] : ["Plan", "Payment"];
  const name = step === "plan" ? "Plan" : step === "account" ? "Account" : "Payment";
  const idx = step === "done" ? steps.length : steps.indexOf(name);
  return (
    <ol className="flex items-center gap-2 px-6 pt-4" aria-label="Checkout progress">
      {steps.map((s, i) => (
        <li key={s} className="flex flex-1 items-center gap-2" aria-current={i === idx ? "step" : undefined}>
          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${i < idx ? "bg-green text-on-accent" : i === idx ? "bg-blue text-white" : "bg-surface-2 text-muted"}`}>
            {i < idx ? <CheckIcon size={12} /> : i + 1}
          </span>
          <span className={`text-xs font-semibold ${i === idx ? "text-ink" : "text-muted"}`}>{s}</span>
          {i < steps.length - 1 && <span className={`h-px flex-1 ${i < idx ? "bg-green" : "bg-line-strong"}`} />}
        </li>
      ))}
    </ol>
  );
}

export function CheckoutModal() {
  const { checkout, closeCheckout, billing, setBilling } = useApp();
  const ent = useEntitlements();
  const [plan, setPlan] = useState<PlanId>("pro");
  const [step, setStep] = useState<Step>("plan");
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAccount, setNeedsAccount] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  // Reset the flow each time the modal opens
  const [openedFor, setOpenedFor] = useState<PlanId | null>(null);
  if (checkout !== openedFor) {
    setOpenedFor(checkout);
    if (checkout) { setPlan(checkout); setStep("plan"); setTried(false); setAgree(false); setError(null); setNeedsAccount(!ent.user); }
  }

  useEffect(() => {
    if (!checkout) return;
    const prev = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && step !== "redirecting") closeCheckout();
      if (e.key === "Tab" && dialog.current) {
        const f = dialog.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, a[href], [tabindex]:not([tabindex='-1'])");
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus(); };
  }, [checkout, closeCheckout, step]);

  // Move focus to the first field of each step
  useEffect(() => {
    if (checkout) dialog.current?.querySelector<HTMLElement>("[data-autofocus], input, button")?.focus();
  }, [checkout, step]);

  if (!checkout) return null;
  const p = PLANS.find((x) => x.id === plan)!;
  const free = plan === "free";
  const amount = chargeKobo(plan, billing) / 100;
  const isCurrent = (id: PlanId) => !!ent.user && ent.plan === id;
  const current = isCurrent(plan);

  const next = () => {
    if (!ent.user) setStep("account");
    else setStep(free ? "done" : "review");
  };

  const pay = async () => {
    setTried(true);
    setError(null);
    if (!agree) return;
    setStep("redirecting");
    try {
      const r = await fetch("/api/checkout/initialize", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan, billing }) });
      const data = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!r.ok || !data.url) throw new Error(data.error ?? "Could not start the payment. Please try again.");
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the payment. Please try again.");
      setStep("review");
    }
  };

  const back = () => setStep("plan");
  const err = "mt-1 text-xs text-red";
  const gold = "bg-gradient-to-r from-[#F8DC8A] via-[#F2C14E] to-[#D79A1D] text-[#2A1C00]";

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => step !== "redirecting" && closeCheckout()}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="co-h" onClick={(e) => e.stopPropagation()} className="max-h-[94vh] w-full max-w-lg animate-[fadeIn_.25s_ease] overflow-y-auto rounded-t-3xl border border-line bg-surface sm:rounded-3xl">
        <div className="flex items-center gap-2 border-b border-line px-6 py-4">
          {(step === "account" || step === "review") && (
            <button onClick={back} className="-ml-2 grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label="Back"><ChevronLeft size={18} /></button>
          )}
          <h2 id="co-h" className="flex-1 font-display text-lg font-semibold text-ink">
            {step === "done" ? "You're all set" : free ? "Create your free account" : "Checkout"}
          </h2>
          {step !== "redirecting" && <button onClick={closeCheckout} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label="Close checkout"><CloseIcon size={18} /></button>}
        </div>
        {step !== "done" && step !== "redirecting" && <Stepper step={step} free={free} needsAccount={needsAccount} />}

        <div className="p-6">
          {/* ---------------- Plan ---------------- */}
          {step === "plan" && (
            <div className="space-y-4">
              <div role="radiogroup" aria-label="Plan" className="space-y-2">
                {PLANS.map((x) => {
                  const price = billing === "monthly" ? x.monthly : x.yearly;
                  const sel = plan === x.id;
                  return (
                    <label key={x.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition-colors ${sel ? (x.popular ? "border-gold/60 bg-gold/[0.07]" : "border-blue bg-blue/10") : "border-line hover:border-line-strong"}`}>
                      <input type="radio" name="plan" checked={sel} onChange={() => setPlan(x.id)} className="sr-only" data-autofocus={sel || undefined} />
                      <span className={`grid h-5 w-5 place-items-center rounded-full border-2 ${sel ? "border-blue" : "border-line-strong"}`}>{sel && <span className="h-2.5 w-2.5 rounded-full bg-blue" />}</span>
                      <span className="flex-1">
                        <span className="flex items-center gap-2 font-semibold text-ink">{x.popular && <CrownIcon size={14} className="text-gold-ink" />}{x.name}
                          {isCurrent(x.id) && <span className="rounded bg-green/15 px-1.5 text-[10px] font-bold text-green-ink">CURRENT</span>}
                        </span>
                        <span className="block text-xs text-muted">{x.blurb}</span>
                      </span>
                      <span className="tnum text-right font-bold text-ink">{price ? formatNaira(price) : "₦0"}<span className="block text-[11px] font-normal text-muted">/month</span></span>
                    </label>
                  );
                })}
              </div>
              {!free && (
                <div className="flex gap-2 text-xs">
                  {(["monthly", "yearly"] as const).map((b) => (
                    <button type="button" key={b} onClick={() => setBilling(b)} aria-pressed={billing === b} className={`flex-1 rounded-lg px-3 py-2 font-semibold capitalize ${billing === b ? "bg-blue/15 text-blue-ink ring-1 ring-blue/30" : "bg-surface-2 text-muted hover:text-ink"}`}>
                      {b}{b === "yearly" && " · save 20%"}
                    </button>
                  ))}
                </div>
              )}
              <button disabled={current || (ent.paid && free)} onClick={next} className={`h-12 w-full rounded-xl text-sm font-bold transition-transform enabled:hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 ${p.popular ? gold : "bg-green text-on-accent"}`}>
                {current ? `You're on ${p.name}` : ent.paid && free ? "Your paid plan includes Free" : "Continue"}
              </button>
            </div>
          )}

          {/* ---------------- Account ---------------- */}
          {step === "account" && (
            <div>
              <p className="mb-4 text-sm text-ink-2">{free ? "Pick a username and password. That's all we need." : `Create an account or log in, then pay for ${p.name}. Your plan is linked to this account.`}</p>
              <AuthForm compact onDone={() => setStep(free ? "done" : "review")} />
            </div>
          )}

          {/* ---------------- Review + pay ---------------- */}
          {step === "review" && (
            <div className="space-y-5">
              <div className={`rounded-2xl border p-4 ${p.popular ? "border-gold/50 bg-gold/[0.06]" : "border-line bg-bg/40"}`}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-semibold text-ink">{p.popular && <CrownIcon size={15} className="text-gold-ink" />}PredictArena {p.name} · {billing}</span>
                  <span className="tnum font-semibold text-ink">{formatNaira(amount)}</span>
                </div>
                <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
                  <div className="flex justify-between"><dt className="text-muted">Account</dt><dd className="font-medium text-ink">{ent.user?.username}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Covers</dt><dd className="text-ink-2">{billing === "yearly" ? "12 months" : "1 month"}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Total today</dt><dd className="tnum font-bold text-ink">{formatNaira(amount)}</dd></div>
                </dl>
              </div>
              <div className="rounded-xl border border-line bg-bg/40 p-3.5 text-xs leading-relaxed text-ink-2">
                <p className="flex items-center gap-2 font-semibold text-ink"><LockIcon size={14} className="text-green-ink" />Secure payment with Paystack</p>
                <p className="mt-1">Pay by card, bank transfer or USSD on Paystack&apos;s secure page. PredictArena never sees or stores your card details. You&apos;ll come straight back here when it&apos;s done.</p>
              </div>
              <label className="flex items-start gap-2.5 text-sm text-ink-2">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} aria-invalid={tried && !agree} className="mt-0.5 h-4 w-4 accent-[var(--color-blue)]" />
                <span>I agree to the <a href="#contact" className="text-blue-ink hover:underline">Terms of Service</a> and <a href="#contact" className="text-blue-ink hover:underline">Privacy Policy</a>, and understand predictions are for information only.</span>
              </label>
              {tried && !agree && <p className={`${err} -mt-2`}>Please accept the terms to continue.</p>}
              {error && <p role="alert" className="rounded-xl border border-red/30 bg-red/10 px-3 py-2.5 text-sm text-ink">{error}</p>}
              <button onClick={() => void pay()} className={`h-12 w-full rounded-xl text-sm font-bold transition-transform hover:-translate-y-0.5 ${p.popular ? gold : "bg-green text-on-accent"}`}>
                Pay {formatNaira(amount)} with Paystack
              </button>
              <p className="flex items-center justify-center gap-1.5 text-xs text-muted"><ShieldIcon size={14} />One payment, no automatic renewal</p>
            </div>
          )}

          {/* ---------------- Redirecting ---------------- */}
          {step === "redirecting" && (
            <div role="status" className="flex flex-col items-center py-10 text-center">
              <span className="h-12 w-12 animate-spin rounded-full border-4 border-line-strong border-t-blue" aria-hidden />
              <p className="mt-5 font-semibold text-ink">Taking you to Paystack…</p>
              <p className="mt-1 text-xs text-muted">Complete the payment there; you&apos;ll return to your account page.</p>
            </div>
          )}

          {/* ---------------- Done (free account) ---------------- */}
          {step === "done" && (
            <div className="text-center">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-green/15 text-green-ink ring-8 ring-green/5"><CheckIcon size={30} /></span>
              <p className="mt-5 font-display text-xl font-bold text-ink">Welcome, {ent.user?.username}</p>
              <p className="mt-1 text-sm text-muted">You get 3 free football predictions every day. Open any card to use one.</p>
              <button onClick={() => { closeCheckout(); setTimeout(() => scrollToId("predictions"), 60); }} className="mt-6 h-12 w-full rounded-xl bg-green text-sm font-bold text-on-accent transition-transform hover:-translate-y-0.5">
                Explore predictions
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
