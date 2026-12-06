"use client";

import { SPORTS } from "@/data/mock";
import { useData } from "./DataContext";
import type { Sport } from "@/data/types";
import { useApp } from "./AppState";
import { Reveal, useHydrated } from "./ui/client";
import { ArrowRight, SportGlyph } from "./ui/Icons";
import { SectionHeading, SPORT_VAR } from "./ui/primitives";

/** Abstract sport art for each card (original line work; swap for photography later). */
function SportArt({ id }: { id: Sport["id"] }) {
  const c = SPORT_VAR[id];
  return (
    <svg viewBox="0 0 320 160" className="h-full w-full transition-transform duration-700 group-hover:scale-110" aria-hidden fill="none" stroke="rgba(255,255,255,.28)" strokeWidth="1.2">
      <defs>
        <radialGradient id={`sa-${id}`} cx="70%" cy="20%" r="90%"><stop offset="0" stopColor={c} stopOpacity=".55" /><stop offset="1" stopColor="#0a0f1c" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="320" height="160" fill={`url(#sa-${id})`} stroke="none" />
      {id === "football" && (<><rect x="20" y="20" width="280" height="120" /><path d="M160 20v120" /><circle cx="160" cy="80" r="26" /><rect x="20" y="50" width="34" height="60" /><rect x="266" y="50" width="34" height="60" /><path d="M60 120Q150 10 250 70" stroke={c} strokeWidth="2" strokeDasharray="3 6" /></>)}
      {id === "basketball" && (<><path d="M20 140h280M160 140V20" /><path d="M60 140a100 100 0 0 1 200 0" /><rect x="120" y="70" width="80" height="70" /><circle cx="160" cy="70" r="22" /><path d="M40 120Q120 0 200 46" stroke={c} strokeWidth="2" strokeDasharray="3 6" /><circle cx="200" cy="46" r="7" fill={c} stroke="none" /></>)}
      {id === "tennis" && (<><rect x="30" y="25" width="260" height="110" /><path d="M30 42h260M30 118h260M160 25v110M95 42v76M225 42v76M95 80h130" /><path d="M50 130Q130 -10 240 60" stroke={c} strokeWidth="2" strokeDasharray="3 6" /><circle cx="240" cy="60" r="6" fill={c} stroke="none" /></>)}
      {id === "golf" && (<>{[40, 70, 100, 130].map((r) => <ellipse key={r} cx="200" cy="110" rx={r} ry={r * 0.35} />)}<path d="M206 110V36l34 13-34 13" stroke="#fff" /><path d="M30 150Q120 40 204 110" stroke={c} strokeWidth="2" strokeDasharray="3 6" /></>)}
    </svg>
  );
}

function SportCard({ sport, index }: { sport: Sport; index: number }) {
  const { now, showSport } = useApp();
  const hydrated = useHydrated();
  const data = useData();
  const c = SPORT_VAR[sport.id];
  const live = sport.id === "football" || sport.id === "basketball";
  return (
    <Reveal delay={index * 80}>
      <button
        onClick={() => showSport(sport.id)}
        className="group relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition-all duration-300 hover:-translate-y-1.5 hover:border-[var(--tint)] hover:shadow-[0_24px_60px_-30px_var(--tint)]"
        style={{ ["--tint" as string]: c }}
        aria-label={`View ${sport.name} predictions`}
      >
        <div className="relative hidden h-40 overflow-hidden border-b border-line bg-bg-2 sm:block">
          <SportArt id={sport.id} />
          <span className="absolute left-4 top-4 grid h-11 w-11 place-items-center rounded-xl bg-bg/70 backdrop-blur" style={{ color: c }}><SportGlyph sport={sport.id} size={24} /></span>
          <span className="absolute right-4 top-4 rounded-full bg-bg/75 px-2.5 py-1 text-[11px] font-semibold text-ink backdrop-blur">
            {live ? (hydrated ? <><span className="tnum">{data.fixtures(sport.id, 0, now).length}</span> events today</> : <span className="skeleton inline-block h-3 w-16 rounded align-middle" />) : "Sample data"}
          </span>
        </div>
        <div className="flex flex-1 flex-col p-4 sm:p-5">
          <span className="mb-2 grid h-9 w-9 place-items-center rounded-lg bg-bg/60 sm:hidden" style={{ color: c }}><SportGlyph sport={sport.id} size={20} /></span>
          <p className="hidden text-xs font-semibold uppercase tracking-wider sm:block" style={{ color: c }}>{sport.tagline}</p>
          <h3 className="font-display text-lg font-bold text-ink sm:mt-1 sm:text-2xl">{sport.name}</h3>
          <p className="mt-0.5 text-xs text-muted sm:hidden">
            {live ? (hydrated ? <><span className="tnum">{data.fixtures(sport.id, 0, now).length}</span> today</> : " ") : "Sample data"}
          </p>
          <p className="mt-2 hidden text-sm leading-relaxed text-muted sm:block">{sport.description}</p>
          <ul className="mt-4 hidden flex-wrap gap-1.5 sm:flex" aria-label="Competitions covered">
            {sport.competitions.map((comp) => <li key={comp} className="rounded-md border border-line bg-bg/40 px-2 py-1 text-[11px] font-medium text-ink-2">{comp}</li>)}
          </ul>
          <span className="mt-auto hidden items-center gap-1.5 pt-5 text-sm font-semibold sm:inline-flex text-ink transition-colors group-hover:text-[var(--tint)]">
            View predictions <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
          </span>
        </div>
      </button>
    </Reveal>
  );
}

export function SportsSection() {
  return (
    <section id="sports" aria-labelledby="sports-h" className="relative py-12 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <Reveal><SectionHeading eyebrow="Four sports, one platform" title={<span id="sports-h">Pick your arena</span>} sub="The same transparent method, tuned to the way each sport is actually won." /></Reveal>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-12 sm:gap-5 xl:grid-cols-4">
          {SPORTS.map((s, i) => <SportCard key={s.id} sport={s} index={i} />)}
        </div>
      </div>
    </section>
  );
}
