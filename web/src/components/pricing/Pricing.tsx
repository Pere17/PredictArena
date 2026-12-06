"use client";

import { useEffect, useRef, useState } from "react";
import { COMPARISON, PLANS, formatNaira } from "@/data/plans";
import { useApp, type Billing } from "../AppState";
import { Reveal, useReducedMotion } from "../ui/client";
import { CardIcon, CheckIcon, ChevronDown, ClockIcon, CrownIcon, ShieldIcon, StarIcon, XIcon } from "../ui/Icons";
import { SampleTag, SectionHeading } from "../ui/primitives";
import { FAQ } from "./FAQ";
import { useEntitlements } from "@/lib/entitlements";

/* ------------------------------ BillingToggle ------------------------------ */
export function BillingToggle({ value, onChange }: { value: Billing; onChange: (b: Billing) => void }) {
  return (
    <div role="radiogroup" aria-label="Billing period" className="relative inline-grid grid-cols-2 rounded-full border border-line bg-surface p-1">
      <span className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-surface-2 ring-1 ring-line-strong transition-transform duration-300 ${value === "yearly" ? "translate-x-full" : ""}`} aria-hidden />
      {(["monthly", "yearly"] as const).map((b) => (
        <button key={b} role="radio" aria-checked={value === b} onClick={() => onChange(b)} className={`relative z-10 flex items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold capitalize transition-colors ${value === b ? "text-ink" : "text-muted"}`}>
          {b}
          {b === "yearly" && <span className="rounded-full bg-green/15 px-2 py-0.5 text-[11px] font-bold text-green-ink">Save 20%</span>}
        </button>
      ))}
    </div>
  );
}

/** Tweens between price values when billing changes. */
function AnimatedPrice({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const reduced = useReducedMotion();
  useEffect(() => {
    const start = performance.now(), a = from.current, b = value;
    let raf = 0;
    const tick = (t: number) => {
      const k = reduced ? 1 : Math.min(1, (t - start) / 450);
      const v = a + (b - a) * (1 - Math.pow(1 - k, 3));
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);
  return <span className="tnum">{formatNaira(Math.round(shown / 10) * 10)}</span>;
}

/* ------------------------------ PricingCard ------------------------------ */
export function PricingCard({ plan, billing }: { plan: (typeof PLANS)[number]; billing: Billing }) {
  const { openCheckout } = useApp();
  const ent = useEntitlements();
  const current = !!ent.user && ent.plan === plan.id;
  const price = billing === "monthly" ? plan.monthly : plan.yearly;
  const pop = plan.popular;
  return (
    <div className={`relative flex h-full flex-col rounded-3xl border p-6 sm:p-7 ${pop ? "z-10 border-gold/60 bg-[linear-gradient(180deg,color-mix(in_oklab,var(--color-gold)_10%,var(--color-surface)),var(--color-surface))] shadow-[0_0_0_1px_rgba(242,193,78,.25),0_30px_80px_-30px_rgba(242,193,78,.45)] lg:scale-[1.04]" : "border-line bg-surface"}`}>
      {pop && (
        <>
          <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl" aria-hidden><span className="absolute inset-y-0 -left-1/3 w-1/3 animate-shimmer bg-gradient-to-r from-transparent via-white/[0.07] to-transparent" /></span>
          <span className="absolute -top-3.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#F8DC8A] via-[#F2C14E] to-[#D79A1D] px-3 py-1 text-xs font-bold text-[#2A1C00]">
            <CrownIcon size={13} /> Most Popular
          </span>
        </>
      )}
      <div className="flex items-center gap-2">
        {pop && <CrownIcon size={20} className="text-gold-ink" />}
        <h3 className={`font-display text-xl font-bold ${pop ? "gold-text" : "text-ink"}`}>{plan.name}</h3>
      </div>
      <p className="mt-1 text-sm text-muted">{plan.blurb}</p>
      <div className="mt-6 flex items-end gap-1.5">
        <span className="font-display text-5xl font-bold tracking-tight text-ink"><AnimatedPrice value={price} /></span>
        <span className="pb-1.5 text-sm text-muted">/month</span>
      </div>
      <p className="mt-1 h-5 text-xs text-muted">{plan.monthly === 0 ? "Free forever" : billing === "yearly" ? `${formatNaira(plan.yearly * 12)} for 12 months` : "Paid monthly · no automatic renewal"}</p>
      <button
        onClick={() => openCheckout(plan.id)}
        disabled={current}
        className={`mt-6 h-12 disabled:cursor-default disabled:opacity-60 disabled:hover:translate-y-0 rounded-xl text-sm font-bold transition-transform hover:-translate-y-0.5 ${pop ? "bg-gradient-to-r from-[#F8DC8A] via-[#F2C14E] to-[#D79A1D] text-[#2A1C00]" : plan.id === "premium" ? "bg-green text-on-accent" : "border border-line-strong text-ink hover:border-ink-2"}`}
      >
        {current ? "✓ Current plan" : ent.paid && plan.id === "free" ? "Included in your plan" : plan.cta}
      </button>
      <ul className="mt-7 space-y-3 border-t border-line pt-6">
        {plan.features.map((f) => (
          <li key={f.label} className={`flex items-start gap-2.5 text-sm ${f.included ? "text-ink-2" : "text-muted line-through decoration-line-strong"}`}>
            {f.neutral ? (
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface-2 text-muted" aria-label="Note"><span className="h-1.5 w-1.5 rounded-full bg-current" /></span>
            ) : (
              <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${f.included ? (pop ? "bg-gold/15 text-gold-ink" : "bg-green/15 text-green-ink") : "bg-surface-2 text-muted"}`} aria-label={f.included ? "Included" : "Not included"}>
                {f.included ? <CheckIcon size={12} /> : <XIcon size={11} />}
              </span>
            )}
            {f.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------ ComparisonTable ------------------------------ */
export function ComparisonTable() {
  const [open, setOpen] = useState(false);
  const cell = (v: string | boolean) =>
    typeof v === "string" ? <span className="tnum text-ink-2">{v}</span>
      : v ? <CheckIcon size={16} className="mx-auto text-green-ink" aria-label="Included" /> : <XIcon size={14} className="mx-auto text-muted/60" aria-label="Not included" />;
  return (
    <div className="rounded-2xl border border-line bg-surface">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="cmp-body" className="flex w-full items-center justify-between p-5 text-left md:pointer-events-none">
        <span className="font-display text-lg font-semibold text-ink">Compare all features</span>
        <ChevronDown className={`text-muted transition-transform md:hidden ${open ? "rotate-180" : ""}`} />
      </button>
      <div id="cmp-body" className="accordion md:grid-rows-[1fr]! md:[&>*]:visible!" data-open={open}>
        <div>
          <div className="overflow-x-auto px-2 pb-4 sm:px-5">
            <table className="w-full min-w-[520px] text-sm">
              <caption className="sr-only">Plan feature comparison</caption>
              <thead>
                <tr className="text-left">
                  <th scope="col" className="py-3 pl-3 text-xs font-semibold uppercase tracking-wider text-muted">Feature</th>
                  {["Free", "Pro", "Premium"].map((p) => <th key={p} scope="col" className={`w-28 py-3 text-center font-display font-semibold ${p === "Pro" ? "text-gold-ink" : "text-ink"}`}>{p}</th>)}
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((r) => (
                  <tr key={r.feature} className="border-t border-line">
                    <th scope="row" className="py-3 pl-3 text-left font-normal text-ink-2">{r.feature}</th>
                    <td className="py-3 text-center">{cell(r.free)}</td>
                    <td className="bg-gold/[0.05] py-3 text-center">{cell(r.pro)}</td>
                    <td className="py-3 text-center">{cell(r.premium)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

const TESTIMONIALS = [
  { name: "Daniel O.", role: "Premium member · Lagos", quote: "The reasoning under each pick is the reason I subscribed. I actually understand why a team is favoured now." },
  { name: "Sophie R.", role: "Pro member · Manchester", quote: "Having football, NBA and tennis in one place with the same layout saves me so much time every morning." },
  { name: "Marcus T.", role: "Premium member · Toronto", quote: "I love that misses stay on the record. The accuracy tracker makes it feel honest." },
];

export function Pricing() {
  const { billing, setBilling } = useApp();
  return (
    <section id="pricing" aria-labelledby="price-h" className="relative overflow-hidden py-12 sm:py-20 lg:py-28">
      <div className="absolute inset-x-0 top-0 -z-10 h-[600px] bg-[radial-gradient(50%_60%_at_50%_0%,color-mix(in_oklab,var(--color-gold)_12%,transparent),transparent)]" aria-hidden />
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeading center eyebrow="Plans" eyebrowColor="var(--color-gold-ink)" title={<span id="price-h">Unlock Unlimited Predictions</span>} sub="Free members get three predictions a day. Pro and Premium members get every prediction, market and line-up across all four sports." />
        </Reveal>
        <div className="mt-8 flex justify-center"><BillingToggle value={billing} onChange={setBilling} /></div>

        <div className="mt-12 grid items-stretch gap-6 lg:grid-cols-3 lg:gap-5">
          {PLANS.map((p, i) => <Reveal key={p.id} delay={i * 90} className={p.popular ? "lg:z-10" : ""}><PricingCard plan={p} billing={billing} /></Reveal>)}
        </div>

        <ul className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-ink-2">
          <li className="flex items-center gap-2"><ShieldIcon size={18} className="text-green-ink" />Secure, encrypted checkout</li>
          <li className="flex items-center gap-2"><ClockIcon size={18} className="text-green-ink" />Your plan switches on instantly</li>
          <li className="flex items-center gap-2"><XIcon size={16} className="text-green-ink" />No automatic renewal</li>
          <li className="flex items-center gap-2">
            <CardIcon size={18} className="text-green-ink" />
            <span className="flex gap-1.5" aria-label="Accepted through Paystack: Visa, Mastercard, Verve, bank transfer, USSD">
              {["Paystack", "VISA", "MC", "Verve", "Transfer", "USSD"].map((b) => <span key={b} className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-muted">{b}</span>)}
            </span>
          </li>
        </ul>

        <div className="mt-12"><ComparisonTable /></div>

        <div className="mt-16">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h3 className="font-display text-2xl font-bold text-ink">What members say</h3>
            <SampleTag>Sample testimonials</SampleTag>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {TESTIMONIALS.map((t, i) => (
              <Reveal key={t.name} delay={i * 80}>
                <figure className="h-full rounded-2xl border border-line bg-surface p-6">
                  <div className="flex gap-0.5 text-gold" aria-label="5 out of 5 stars">{Array.from({ length: 5 }, (_, j) => <StarIcon key={j} size={15} filled />)}</div>
                  <blockquote className="mt-4 text-[15px] leading-relaxed text-ink-2">&ldquo;{t.quote}&rdquo;</blockquote>
                  <figcaption className="mt-5 flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-blue to-green font-display text-sm font-bold text-white">{t.name[0]}</span>
                    <span><span className="block text-sm font-semibold text-ink">{t.name}</span><span className="text-xs text-muted">{t.role}</span></span>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>

        <div className="mt-20"><FAQ /></div>
      </div>
    </section>
  );
}
