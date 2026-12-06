"use client";

import Link from "next/link";
import type { SportId } from "@/data/types";
import type { LockReason } from "@/lib/entitlements";
import { scrollToId } from "../AppState";
import { CrownIcon, LockIcon } from "../ui/Icons";

const SPORT_NAME: Record<SportId, string> = { football: "Football", basketball: "Basketball", tennis: "Tennis", golf: "Golf" };

/** Shown over locked fixture content: needs an account, daily free limit used, or a Premium-only sport. */
export function LockedPredictionOverlay({ reason = "limit", sport = "football", compact = false }: { reason?: LockReason; sport?: SportId; compact?: boolean }) {
  const shell = "absolute inset-0 z-10 grid place-items-center rounded-xl bg-gradient-to-b from-surface/40 via-surface/80 to-surface/95 p-4";
  if (reason === "loading" || reason === "reveal") {
    return (
      <div className={shell} role="status">
        <div className="flex flex-col items-center gap-3 text-sm text-ink-2">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-green" aria-hidden />
          {reason === "reveal" ? "Opening your prediction…" : "Loading prediction…"}
        </div>
      </div>
    );
  }
  if (reason === "login") {
    const next = typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.hash || ""}`;
    return (
      <div className={shell}>
        <div className="max-w-xs text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-green/15 text-green-ink ring-1 ring-green/40"><LockIcon size={20} /></span>
          {!compact && <p className="mt-3 font-display text-base font-semibold text-ink">Log in to see this prediction</p>}
          <p className="mt-1 text-xs text-muted">A free account opens 3 football predictions a day. It only takes a username and password.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href={`/signup?next=${encodeURIComponent(next)}`} className="inline-flex h-10 items-center rounded-xl bg-green px-4 text-sm font-bold text-on-accent transition-transform hover:-translate-y-0.5">Create free account</Link>
            <Link href={`/login?next=${encodeURIComponent(next)}`} className="inline-flex h-10 items-center rounded-xl border border-line-strong px-4 text-sm font-semibold text-ink hover:border-ink-2">Log in</Link>
          </div>
        </div>
      </div>
    );
  }
  const title = reason === "sport" ? `${SPORT_NAME[sport]} predictions need Pro or Premium` : "You've used today's free predictions";
  const body = reason === "sport"
    ? "The free plan covers football. Pro unlocks basketball, tennis and golf, with every market and table."
    : "Free members get 3 predictions a day. Pro unlocks every prediction and market across all four sports.";
  return (
    <div className={shell}>
      <div className="max-w-xs text-center">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-gold/15 text-gold-ink ring-1 ring-gold/40"><LockIcon size={20} /></span>
        {!compact && <p className="mt-3 font-display text-base font-semibold text-ink">{title}</p>}
        <p className="mt-1 text-xs text-muted">{body}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button onClick={() => scrollToId("pricing")} className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#F8DC8A] via-[#F2C14E] to-[#D79A1D] px-4 text-sm font-bold text-[#2A1C00] transition-transform hover:-translate-y-0.5">
            <CrownIcon size={15} /> See plans
          </button>
        </div>
      </div>
    </div>
  );
}
