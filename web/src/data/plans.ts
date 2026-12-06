import type { PlanId } from "@/components/AppState";

/**
 * Prices in Nigerian naira, charged through Paystack: Free, Pro (NGN 5,000/month, full access)
 * and Premium (NGN 10,000/month, everything in Pro plus the analyst extras).
 * `monthly` / `yearly` are the per-month price for each billing period (yearly = 20% off).
 */
export const CURRENCY = "NGN";
export const formatNaira = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
export const PLANS: {
  id: PlanId; name: string; blurb: string; monthly: number; yearly: number; cta: string; popular?: boolean;
  features: { label: string; included: boolean; neutral?: boolean }[];
}[] = [
  {
    id: "free", name: "Free", blurb: "Get a feel for the model.", monthly: 0, yearly: 0, cta: "Sign Up Free",
    features: [
      { label: "3 predictions per day", included: true }, { label: "Football only", included: true }, { label: "Basic match info", included: true },
      { label: "Ads shown", included: true, neutral: true }, { label: "Markets, standings & line-ups", included: false }, { label: "Tip of the Day", included: false }, { label: "Accuracy tracker", included: false },
    ],
  },
  {
    id: "pro", name: "Pro", blurb: "Full access across all four sports.", monthly: 5000, yearly: 4000, cta: "Go Pro", popular: true,
    features: [
      { label: "Unlimited predictions", included: true }, { label: "All 4 sports", included: true }, { label: "Full match tabs: markets, standings, line-ups, H2H", included: true },
      { label: "Confidence scores", included: true }, { label: "Tip of the Day", included: true }, { label: "Ad-free", included: true }, { label: "Personal accuracy tracker", included: true },
    ],
  },
  {
    id: "premium", name: "Premium", blurb: "For analysts who want everything.", monthly: 10000, yearly: 8000, cta: "Go Premium",
    features: [
      { label: "Everything in Pro", included: true }, { label: "Advanced analytics charts", included: true }, { label: "Early access to predictions", included: true },
      { label: "Custom alerts for favourite teams", included: true }, { label: "Data export (CSV)", included: true }, { label: "Priority support", included: true },
    ],
  },
];

export const COMPARISON: { feature: string; free: string | boolean; premium: string | boolean; pro: string | boolean }[] = [
  { feature: "Daily predictions", free: "3", premium: "Unlimited", pro: "Unlimited" },
  { feature: "Sports", free: "Football", premium: "All 4", pro: "All 4" },
  { feature: "Predicted score & confidence", free: true, premium: true, pro: true },
  { feature: "Markets probability table", free: false, premium: true, pro: true },
  { feature: "Standings, line-ups & injuries", free: false, premium: true, pro: true },
  { feature: "Head-to-head history", free: false, premium: true, pro: true },
  { feature: "Tip of the Day", free: false, premium: true, pro: true },
  { feature: "Personal accuracy tracker", free: false, premium: true, pro: true },
  { feature: "Ad-free", free: false, premium: true, pro: true },
  { feature: "Advanced analytics charts", free: false, premium: true, pro: false },
  { feature: "Early access to predictions", free: false, premium: true, pro: false },
  { feature: "Custom team alerts", free: false, premium: true, pro: false },
  { feature: "Data export", free: false, premium: true, pro: false },
  { feature: "Support", free: "Community", premium: "Priority", pro: "Email" },
];

/** Amount charged at checkout, in kobo (1 naira = 100 kobo). Yearly is billed as 12 months up front. */
export function chargeKobo(plan: PlanId, billing: "monthly" | "yearly"): number {
  const p = PLANS.find((x) => x.id === plan);
  if (!p || plan === "free") return 0;
  return (billing === "yearly" ? p.yearly * 12 : p.monthly) * 100;
}

/** Payments at the earlier full-access price (NGN 2,000/month, which the Python app also charged)
 *  count as Pro. The earlier NGN 5,000 / 48,000 prices equal today's Pro, so they match above. */
const LEGACY: Record<number, { plan: PlanId; billing: "monthly" | "yearly" }> = {
  200000: { plan: "pro", billing: "monthly" }, 1920000: { plan: "pro", billing: "yearly" },
};

/** Which plan a stored payment bought, from its amount. Unknown amounts count as Pro monthly. */
export function planFromKobo(kobo: number): { plan: PlanId; billing: "monthly" | "yearly" } {
  for (const plan of ["pro", "premium"] as const)
    for (const billing of ["monthly", "yearly"] as const)
      if (chargeKobo(plan, billing) === kobo) return { plan, billing };
  return LEGACY[kobo] ?? { plan: "pro", billing: "monthly" };
}
