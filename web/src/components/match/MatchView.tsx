"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { PublicFeed } from "@/data/feed-types";
import type { MatchFixture, Side } from "@/data/types";
import { liveFixtureById } from "@/data/live";
import { unlock } from "@/lib/account";
import { useEntitlements } from "@/lib/entitlements";
import { useApp } from "../AppState";
import { ConfidenceMeter, FormDots, StatusBadge, TeamBadge } from "../ui/primitives";
import { useHydrated } from "../ui/client";
import { ChevronLeft, LockIcon } from "../ui/Icons";
import { InfoPanel, MarketsTable, PredictionPanel, StandingsMini } from "../fixtures/panels";
import { LockedPredictionOverlay } from "../fixtures/LockedPredictionOverlay";
import { TeamNews } from "../news/TeamNews";
import { LastFive } from "./LastFive";

function Team({ side, f, align }: { side: Side; f: MatchFixture; align: "left" | "right" }) {
  const meta = f.sport === "basketball" ? side.record : side.position ? `${side.position}${["th", "st", "nd", "rd"][(side.position % 100 - 20) % 10] || ["th", "st", "nd", "rd"][side.position % 100] || "th"} in the table` : "";
  return (
    <div className={`flex min-w-0 flex-col items-center gap-3 text-center sm:flex-row sm:gap-4 ${align === "right" ? "sm:flex-row-reverse sm:text-right" : "sm:text-left"}`}>
      <TeamBadge short={side.short} color={side.color} size={56} logo={side.logo} />
      <div className="min-w-0">
        <p className="font-display text-lg font-bold leading-tight text-ink sm:text-2xl">{side.name}</p>
        {meta && <p className="tnum mt-1 text-xs text-muted">{meta}</p>}
        <div className={`mt-2 flex justify-center ${align === "right" ? "sm:justify-end" : "sm:justify-start"}`}><FormDots form={side.form} label={side.name} /></div>
      </div>
    </div>
  );
}

function Section({ id, title, children, className = "" }: { id: string; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`rounded-2xl border border-line bg-surface p-5 sm:p-6 ${className}`}>
      <h2 id={id} className="mb-4 font-display text-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function MatchView({ feed, id, title, competition, kickoff }: { feed: PublicFeed; id: string; title: string; competition: string; kickoff: string }) {
  const { now } = useApp();
  const hydrated = useHydrated();
  const ent = useEntitlements();
  const [busy, setBusy] = useState(false);
  const base = useMemo(() => (hydrated ? liveFixtureById(feed, id, now) : null), [hydrated, feed, id, now]);
  const f = base ? ent.resolve(base) : null;
  const reason = f ? (f.noPrediction ? null : ent.lockReason(f)) : null;

  const reveal = async () => { setBusy(true); await unlock(id); setBusy(false); };
  const when = hydrated ? new Date(kickoff).toLocaleString([], { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <Link href="/#predictions" className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink"><ChevronLeft size={16} />All predictions</Link>

      <header className="mt-5 rounded-3xl border border-line bg-surface p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
          <span className="font-semibold uppercase tracking-wider">{competition}</span>
          <time dateTime={kickoff} className="tnum">{when || kickoff.slice(0, 10)}</time>
        </div>
        <h1 className="sr-only">{title} prediction</h1>
        {f ? (
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
            <Team side={f.home} f={f} align="left" />
            <div className="flex flex-col items-center gap-2">
              <StatusBadge status={f.status} minute={f.minute} result={f.result} correct={f.correct} />
              {f.result ? (
                <span className="tnum font-display text-3xl font-bold text-ink sm:text-4xl">{f.result[0]}–{f.result[1]}</span>
              ) : (
                <span className="text-sm text-muted">{f.sport === "basketball" ? "Tip-off" : "Kick-off"} {hydrated && new Date(f.kickoff).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
              )}
            </div>
            <Team side={f.away} f={f} align="right" />
          </div>
        ) : (
          <div className="mt-6 flex items-center justify-between gap-6"><div className="skeleton h-14 w-40 rounded-xl" /><div className="skeleton h-10 w-20 rounded-xl" /><div className="skeleton h-14 w-40 rounded-xl" /></div>
        )}
      </header>

      {f && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <Section id="pred-h" title="Prediction">
              {f.noPrediction ? (
                <p className="text-sm text-muted">No prediction was stored for this fixture before it started, so there is nothing to show or score.</p>
              ) : (
                <div className="relative min-h-[260px]">
                  <div className={reason ? "pointer-events-none select-none blur-[7px]" : ""} aria-hidden={!!reason}>
                    <div className="mb-5 flex flex-wrap items-center gap-4">
                      <span className="tnum rounded-xl border border-line-strong bg-bg/60 px-4 py-2 font-display text-2xl font-bold text-ink">
                        {f.prediction.headline ?? `${f.prediction.score[0]} – ${f.prediction.score[1]}`}
                      </span>
                      <div>
                        <p className="text-xs text-muted">{f.prediction.headline ? "Win chance" : "Likely score"}</p>
                        <ConfidenceMeter level={f.prediction.confidence} pct={f.prediction.confidencePct} />
                      </div>
                    </div>
                    {reason ? <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-surface-2" />)}</div> : <PredictionPanel fixture={f} full />}
                  </div>
                  {reason === "reveal" ? (
                    <div className="absolute inset-0 z-10 grid place-items-center rounded-xl bg-gradient-to-b from-surface/40 via-surface/80 to-surface/95 p-4">
                      <div className="max-w-xs text-center">
                        <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-gold/15 text-gold-ink ring-1 ring-gold/40"><LockIcon size={20} /></span>
                        <p className="mt-3 font-display text-base font-semibold text-ink">Reveal this prediction</p>
                        <p className="mt-1 text-xs text-muted">Uses 1 of your {ent.left} free predictions left today. Opening it again later is free.</p>
                        <button onClick={() => void reveal()} disabled={busy} className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-green px-5 text-sm font-bold text-on-accent disabled:opacity-70">
                          {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-on-accent/30 border-t-on-accent" aria-hidden />}Reveal prediction
                        </button>
                      </div>
                    </div>
                  ) : reason ? <LockedPredictionOverlay reason={reason} sport={f.sport} /> : null}
                </div>
              )}
            </Section>
            {f.markets.length > 0 && !reason && (
              <Section id="mk-h" title="Probabilities by market"><MarketsTable markets={f.markets} /></Section>
            )}
            <Section id="info-h" title={f.sport === "basketball" ? "Match info & form" : "Match info & head-to-head"}><InfoPanel fixture={f} /></Section>
          </div>
          <div className="space-y-6">
            {f.standings && <Section id="tbl-h" title={f.sport === "basketball" ? "NBA standings" : `${competition} table`}><StandingsMini compact rows={f.standings} variant={f.sport === "basketball" ? "basketball" : "football"} /></Section>}
            <Section id="news-h" title="Team news"><TeamNews feed={feed} home={f.home.name} away={f.away.name} /></Section>
            <Section id="last5-h" title={f.sport === "basketball" ? "Last 5 games" : "Last 5 matches"}><LastFive fixture={f} /></Section>
          </div>
        </div>
      )}
    </div>
  );
}
