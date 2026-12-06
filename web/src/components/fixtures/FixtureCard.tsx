"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { MatchFixture, Side } from "@/data/types";
import { ConfidenceMeter, FormDots, PlayerAvatar, StatusBadge, TeamBadge } from "../ui/primitives";
import { Flag } from "../ui/Flag";
import { ArrowRight, ChevronDown, CrownIcon, EyeIcon, LockIcon, StarIcon } from "../ui/Icons";
import { LocalTime, Tabs } from "../ui/client";
import { InfoPanel, LineupPitch, MarketsTable, PlayersPanel, PredictionPanel, StandingsMini, TennisStatsPanel } from "./panels";
import { LockedPredictionOverlay } from "./LockedPredictionOverlay";
import type { LockReason } from "@/lib/entitlements";
import { useAccount } from "@/lib/account";

type TabId = "prediction" | "markets" | "standings" | "lineups" | "players" | "stats" | "info";

export const TABS: Record<MatchFixture["sport"], { id: TabId; label: string }[]> = {
  football: [{ id: "prediction", label: "Prediction" }, { id: "markets", label: "Markets" }, { id: "standings", label: "Standings" }, { id: "lineups", label: "Lineups" }, { id: "info", label: "Info" }],
  basketball: [{ id: "prediction", label: "Prediction" }, { id: "markets", label: "Markets" }, { id: "players", label: "Players" }, { id: "standings", label: "Standings" }, { id: "info", label: "Info" }],
  tennis: [{ id: "prediction", label: "Prediction" }, { id: "markets", label: "Markets" }, { id: "stats", label: "Stats" }, { id: "info", label: "Info" }],
};

/** Tabs this fixture has data for (live fixtures have no line-ups or player projections). */
export function tabsFor(f: MatchFixture) {
  return TABS[f.sport].filter((t) =>
    (t.id !== "lineups" || !!f.lineups) && (t.id !== "players" || !!f.basketball) && (t.id !== "stats" || !!f.tennis) &&
    (t.id !== "markets" || f.markets.length > 0 || !!f.gated) && (t.id !== "standings" || !!f.standings || f.source !== "live"));
}

const metaOf = (side: Side, sport: MatchFixture["sport"]) =>
  sport === "tennis" ? `#${side.position}` : sport === "basketball" ? side.record ?? "" : side.position ? ordinal(side.position) : "";

/** Phones: one line per side, scoreboard style (crest, name, position, score). */
function PhoneRows({ f }: { f: MatchFixture }) {
  const score = f.status === "live" && f.liveScore ? f.liveScore : f.status === "finished" ? f.result : undefined;
  const live = f.status === "live";
  return (
    <div className="flex items-center gap-3 sm:hidden">
      <div className="min-w-0 flex-1 space-y-2">
        {[f.home, f.away].map((side, i) => (
          <div key={i} className="flex items-center gap-2.5">
            {f.sport === "tennis" ? <PlayerAvatar name={side.name} size={26} /> : <TeamBadge short={side.short} color={side.color} size={26} logo={side.logo} />}
            {side.flag && <Flag code={side.flag} />}
            <span className="min-w-0 truncate text-[15px] font-semibold text-ink">{side.name}</span>
            <span className="tnum shrink-0 text-[11px] text-muted">{metaOf(side, f.sport)}</span>
            {score && <span className={`tnum ml-auto shrink-0 pl-2 text-lg font-bold ${live ? "text-red" : "text-ink"}`}>{score[i]}</span>}
          </div>
        ))}
      </div>
      {!score && (
        <div className="flex w-16 shrink-0 flex-col items-center border-l border-line pl-3">
          {live ? <span className="text-[11px] font-semibold uppercase tracking-wider text-red">In play</span>
            : f.status === "postponed" ? <span className="text-center text-[11px] font-semibold text-muted">{f.minute ?? "Postponed"}</span>
            : <span className="tnum text-sm font-semibold text-ink"><LocalTime iso={f.kickoff} /></span>}
        </div>
      )}
    </div>
  );
}

function SideBlock({ side, align, sport }: { side: Side; align: "left" | "right"; sport: MatchFixture["sport"] }) {
  const individual = sport === "tennis";
  const meta = metaOf(side, sport);
  return (
    <div className={`flex min-w-0 flex-col items-center gap-1.5 text-center sm:items-center sm:gap-3 ${align === "right" ? "sm:flex-row-reverse sm:text-right" : "sm:flex-row sm:text-left"}`}>
      {individual ? <PlayerAvatar name={side.name} size={38} /> : <TeamBadge short={side.short} color={side.color} size={38} logo={side.logo} />}
      <div className="min-w-0">
        <p className={`flex items-center justify-center gap-1.5 ${align === "right" ? "sm:justify-end" : "sm:justify-start"}`}>
          {side.flag && <Flag code={side.flag} />}
          <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-ink sm:truncate sm:text-[15px]">{side.name}</span>
        </p>
        <p className={`mt-1 flex items-center justify-center gap-2 text-[11px] text-muted ${align === "right" ? "sm:justify-end" : "sm:justify-start"}`}>
          <span className="tnum" title={individual ? "World ranking" : sport === "basketball" ? "Record" : "League position"}>{meta}</span>
          <span className="hidden sm:inline-flex"><FormDots form={side.form} label={side.name} /></span>
        </p>
      </div>
    </div>
  );
}
const ordinal = (n: number) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

export function FixtureCard({ fixture, lockReason = null, onView, preview = false, className = "" }: { fixture: MatchFixture; lockReason?: LockReason; onView?: () => void; preview?: boolean; className?: string }) {
  const f = fixture;
  const none = !!f.noPrediction;
  const locked = lockReason !== null || none;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabId>("prediction");
  const uid = useId().replace(/:/g, "");
  const tabs = tabsFor(f);
  const lockedTabs: TabId[] = lockReason !== null ? tabs.map((t) => t.id).filter((t) => t !== "info" && t !== "standings") : [];
  const current: TabId = tabs.some((t) => t.id === tab) ? tab : "prediction";
  const tabLocked = lockedTabs.includes(current);
  const score = f.prediction.score;
  const fav = useAccount().user?.favourite;
  const mine = !!fav && fav.sport === f.sport && (f.home.id === fav.key || f.away.id === fav.key);
  const tagTone = f.prediction.tag === "Draw" ? "bg-draw/20 text-ink-2" : f.prediction.tag.includes("Over") || f.prediction.tag === "BTTS" ? "bg-blue/15 text-blue-ink" : "bg-green/15 text-green-ink";

  /** Featured card (hero): shows the prediction itself. */
  const pickHeader = (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <StatusBadge status={f.status} minute={f.minute} result={f.result} correct={f.correct} />
        <div className="flex items-center gap-2">
          {none ? <span className="rounded-md bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">No prediction stored</span>
            : lockReason === "reveal" ? <span className="inline-flex items-center gap-1 rounded-md bg-gold/12 px-2 py-0.5 text-[11px] font-semibold text-gold-ink ring-1 ring-gold/30"><LockIcon size={11} />Open to reveal</span>
            : <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${tagTone} ${locked ? "select-none blur-[5px]" : ""}`}>{f.prediction.tag}</span>}
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
        <SideBlock side={f.home} align="left" sport={f.sport} />
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-[11px] font-medium text-muted">
            {f.status === "live" && f.liveScore ? (
              <span className="tnum text-sm font-bold text-red">{f.liveScore[0]} – {f.liveScore[1]}</span>
            ) : f.status === "finished" ? "Final" : <LocalTime iso={f.kickoff} />}
          </span>
          <span className="relative">
            <span className={`tnum inline-flex min-w-[76px] items-center justify-center rounded-xl border border-line-strong bg-bg/60 px-3 py-1.5 text-lg font-bold text-ink ${locked ? "select-none blur-[6px]" : ""}`} aria-label={none ? "No prediction" : locked ? "Prediction locked" : f.prediction.headline ? `Win chance ${f.prediction.headline}` : `Predicted score ${score[0]} to ${score[1]}`}>
              {none ? "—" : f.prediction.headline ?? (f.sport === "basketball" ? `${score[0]}–${score[1]}` : `${score[0]} – ${score[1]}`)}
            </span>
            {locked && !none && <LockIcon size={15} className="absolute inset-0 m-auto text-gold-ink" />}
          </span>
          <span className={locked ? `blur-[4px] ${none ? "opacity-0" : ""}` : ""} aria-hidden={locked}><ConfidenceMeter level={f.prediction.confidence} pct={f.prediction.confidencePct} compact /></span>
        </div>
        <SideBlock side={f.away} align="right" sport={f.sport} />
      </div>
    </>
  );

  if (preview) return <article className={`rounded-2xl border border-line bg-surface p-4 sm:p-5 ${className}`}>{pickHeader}</article>;

  /** List card: just the fixture. The prediction is inside, one click away. */
  const access = none ? null
    : lockReason === "reveal" ? <span className="inline-flex items-center gap-1 rounded-md bg-gold/12 px-2 py-0.5 text-[11px] font-semibold text-gold-ink ring-1 ring-gold/30"><LockIcon size={11} />Open to reveal</span>
    : lockReason === "sport" || lockReason === "limit" ? <span className="inline-flex items-center gap-1 rounded-md bg-gold/12 px-2 py-0.5 text-[11px] font-semibold text-gold-ink ring-1 ring-gold/30"><CrownIcon size={11} />Pro</span>
    : lockReason === "login" ? <span className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted"><LockIcon size={11} />Members</span>
    : null;
  const cta = none ? "No prediction stored"
    : lockReason === "reveal" ? "Reveal prediction"
    : lockReason === "login" ? "Log in to view prediction"
    : lockReason === "sport" || lockReason === "limit" ? "Pro prediction"
    : lockReason === "loading" ? "Loading…"
    : open ? "Hide prediction" : "View prediction";
  const header = (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <StatusBadge status={f.status} minute={f.minute} correct={f.correct} />
          {mine && <span className="inline-flex items-center gap-1 rounded-md bg-gold/12 px-2 py-0.5 text-[11px] font-semibold text-gold-ink"><StarIcon size={11} filled />Your team</span>}
        </span>
        {none ? <span className="rounded-md bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">No prediction stored</span> : access}
      </div>
      <PhoneRows f={f} />
      <div className="hidden grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:grid sm:gap-4">
        <SideBlock side={f.home} align="left" sport={f.sport} />
        <div className="flex min-w-[64px] flex-col items-center gap-1">
          {f.status === "live" && f.liveScore ? (
            <><span className="text-[11px] font-semibold uppercase tracking-wider text-red">Live</span><span className="tnum text-xl font-bold text-red">{f.liveScore[0]} – {f.liveScore[1]}</span></>
          ) : f.status === "finished" && f.result ? (
            <><span className="text-[11px] font-medium text-muted">Full time</span><span className="tnum text-xl font-bold text-ink">{f.result[0]} – {f.result[1]}</span></>
          ) : f.status === "live" ? (
            <><span className="text-[11px] font-semibold uppercase tracking-wider text-red">In play</span><span className="text-xs font-medium uppercase tracking-wider text-muted">vs</span></>
          ) : f.status === "postponed" ? (
            <><span className="text-[11px] font-semibold text-muted">{f.minute ?? "Postponed"}</span><span className="text-xs font-medium uppercase tracking-wider text-muted">vs</span></>
          ) : (
            <><span className="text-sm font-semibold text-ink"><LocalTime iso={f.kickoff} /></span><span className="text-xs font-medium uppercase tracking-wider text-muted">vs</span></>
          )}
        </div>
        <SideBlock side={f.away} align="right" sport={f.sport} />
      </div>
    </>
  );

  return (
    <article className={`group rounded-2xl border bg-surface transition-[border-color,transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_40px_-20px_rgba(0,0,0,.6)] ${mine ? "border-gold/40" : open ? "border-line-strong" : "border-line hover:border-line-strong"} ${className}`}>
      <button
        type="button"
        onClick={() => { if (!open) onView?.(); setOpen((o) => !o); }}
        aria-expanded={open}
        aria-controls={`${uid}-body`}
        aria-label={`${f.home.name} versus ${f.away.name}. ${open ? "Hide" : "Show"} the prediction and match details`}
        className="block w-full rounded-2xl p-4 text-left sm:p-5"
      >
        {header}
        <span className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
          <span className={`inline-flex items-center gap-1.5 font-semibold ${none ? "text-muted" : lockReason && lockReason !== "reveal" ? "text-gold-ink" : "text-blue-ink"}`}>
            {!none && (lockReason && lockReason !== "reveal" && lockReason !== "loading" ? <LockIcon size={14} /> : <EyeIcon size={14} />)}{cta}
          </span>
          <span className="inline-flex items-center gap-1 font-medium group-hover:text-ink">
            {open ? "Close" : "Details"} <ChevronDown size={16} className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
          </span>
        </span>
      </button>

      <div className="accordion" data-open={open} id={`${uid}-body`}>
        <div>
          <div className="border-t border-line px-4 pb-5 pt-3 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <Tabs idPrefix={uid} label="Match details" tabs={tabs} value={current} onChange={setTab} size="sm" locked={lockedTabs} />
              {f.source === "live" && <Link href={`/match/${f.id}`} prefetch={false} className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-blue-ink hover:underline sm:inline-flex">Full analysis <ArrowRight size={13} /></Link>}
            </div>
            <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${current}`} className={`relative mt-4 ${tabLocked ? "min-h-[250px]" : "min-h-[140px]"}`}>
              <div className={tabLocked ? "pointer-events-none select-none blur-[7px]" : ""} aria-hidden={tabLocked}>
                {current === "prediction" && (none ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No prediction was stored for this fixture before kick-off, so there is nothing to show or score here.</p> : <PredictionPanel fixture={f} />)}
                {current === "markets" && <MarketsTable markets={f.markets} />}
                {current === "standings" && <StandingsMini rows={f.standings} variant={f.sport === "basketball" ? "basketball" : "football"} />}
                {current === "lineups" && f.lineups && <LineupPitch fixture={f} />}
                {current === "players" && <PlayersPanel fixture={f} />}
                {current === "stats" && <TennisStatsPanel fixture={f} />}
                {current === "info" && <InfoPanel fixture={f} />}
              </div>
              {tabLocked && <LockedPredictionOverlay reason={lockReason} sport={f.sport} />}
              {f.source === "live" && <Link href={`/match/${f.id}`} prefetch={false} className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-ink hover:underline sm:hidden">Full analysis <ArrowRight size={13} /></Link>}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
