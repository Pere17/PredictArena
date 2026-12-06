"use client";

import { competitionById } from "@/data/mock";
import { useData } from "./DataContext";
import { useApp, scrollToId } from "./AppState";
import { Collage } from "./hero/Collage";
import { DataField } from "./hero/DataField";
import { FixtureCard } from "./fixtures/FixtureCard";
import { LogoMark } from "./Logo";
import { CountUp, useHydrated } from "./ui/client";
import { ArrowRight, PlayIcon, SparkIcon } from "./ui/Icons";
import { Bar } from "./ui/primitives";

function useStats() {
  const data = useData();
  const teams = data.feed ? Object.values(data.feed.football.leagues).reduce((n, l) => n + l.table.length, 0) + data.feed.nba.standings.length : 0;
  const upcoming = data.feed ? data.feed.football.fixtures.length + data.feed.nba.games.length : 140;
  return [
    { to: 4, suffix: "", label: "Sports" },
    { to: (["football", "basketball", "tennis", "golf"] as const).reduce((n, sp) => n + data.competitions(sp).length, 0), suffix: "", label: "Leagues & tours" },
    { to: upcoming, suffix: "", label: data.feed ? "Fixtures predicted" : "Daily predictions" },
    ...(teams ? [{ to: teams, suffix: "", label: "Teams covered", gold: true }] : [{ to: 3, suffix: "", label: "Free picks a day", gold: true }]),
  ];
}

function HeroPreview() {
  const { now } = useApp();
  const hydrated = useHydrated();
  const data = useData();
  const f = hydrated ? data.hero(now) : null;
  const m = f?.markets[0]?.rows;
  const recent = data.recent[0];
  const when = f ? (new Date(f.kickoff).toDateString() === now.toDateString() ? "Today" : new Date(f.kickoff).toLocaleDateString([], { weekday: "long" })) : "";
  return (
    <div className="relative mx-auto w-full max-w-[520px] [perspective:1400px]">
      <div className="absolute -inset-10 rounded-[40px] bg-[radial-gradient(closest-side,rgba(43,227,139,.22),transparent)] blur-2xl" aria-hidden />
      <div className="relative animate-float">
        <div className="transition-transform duration-700 [transform:rotateY(-14deg)_rotateX(8deg)_rotateZ(1deg)] [transform-style:preserve-3d] hover:[transform:rotateY(-4deg)_rotateX(3deg)]">
          <div className="rounded-[22px] border border-line-strong bg-surface/80 p-2 shadow-[0_40px_80px_-30px_rgba(0,0,0,.8)] backdrop-blur">
            <div className="flex items-center justify-between px-3 py-2 text-[11px] text-muted">
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-green" />{f ? `${competitionById(f.competitionId)?.name ?? ""} · ${when}` : "Featured prediction"}</span>
              <span>{f?.prediction.model ?? "Featured"}</span>
            </div>
            {f ? <FixtureCard fixture={f} preview /> : <div className="skeleton h-[150px] rounded-2xl" />}
            <div className="grid grid-cols-3 gap-2 p-3">
              {(m ?? [{ label: "—", pct: 0 }, { label: "—", pct: 0 }, { label: "—", pct: 0 }]).map((r, i) => (
                <div key={i} className="rounded-xl bg-bg/50 p-2.5">
                  <p className="truncate text-[11px] text-muted">{r.label}</p>
                  <p className="tnum text-base font-bold text-ink">{r.pct}%</p>
                  <Bar pct={r.pct} color="var(--color-green)" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="absolute -bottom-6 -left-4 hidden items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-xl sm:flex">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-green/15 text-green-ink"><SparkIcon size={15} /></span>
          <span><span className="block font-semibold text-ink">{recent?.hit ? "Prediction hit" : "Latest result"}</span><span className="text-muted">{recent ? `${recent.match}${recent.hit ? " ✓" : ""}` : "—"}</span></span>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  const STATS = useStats();
  return (
    <section id="home" aria-labelledby="hero-h" className="relative isolate overflow-hidden pt-[68px]">
      <div className="absolute inset-0 -z-10">
        <Collage />
        <div className="absolute inset-0 bg-[linear-gradient(100deg,var(--color-bg)_30%,color-mix(in_oklab,var(--color-bg)_70%,transparent)_60%,color-mix(in_oklab,var(--color-bg)_45%,transparent))]" />
        <DataField />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-bg to-transparent" />
      </div>

      <div className="mx-auto grid max-w-[1440px] items-center gap-14 px-4 pb-10 pt-8 sm:px-6 sm:pb-20 sm:pt-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:px-8 lg:pb-28 lg:pt-24">
        <div>
          <div className="mb-5 inline-flex items-center gap-2.5 rounded-full border border-line bg-surface/70 py-1.5 pl-1.5 pr-4 backdrop-blur">
            <LogoMark size={26} />
            <span className="text-sm font-semibold text-ink">PredictArena</span>
            <span className="h-3.5 w-px bg-line-strong" />
            <span className="text-xs text-muted">Football · Basketball · Tennis · Golf</span>
          </div>
          <h1 id="hero-h" className="font-display text-[42px] font-extrabold leading-[1.02] tracking-tight text-ink sm:text-6xl lg:text-[76px]">
            Where Sports<br />Meet <span className="bg-gradient-to-r from-green via-[#5fe3b0] to-blue bg-clip-text text-transparent">Intelligence</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-2 sm:mt-6 sm:text-lg">
            Data-driven predictions for Europe&apos;s top football leagues, the NBA and the big tennis and golf tours. Every pick comes with a probability, a confidence level and the reasoning behind it, so you understand the game, not just the score.
          </p>
          <div className="mt-6 flex flex-wrap gap-3 sm:mt-8">
            <button onClick={() => scrollToId("predictions")} className="inline-flex h-13 items-center gap-2 rounded-xl bg-green px-6 text-base font-bold text-on-accent shadow-[0_10px_40px_-10px_rgba(43,227,139,.7)] transition-transform hover:-translate-y-0.5">
              Explore Predictions <ArrowRight size={18} />
            </button>
            <button onClick={() => scrollToId("simulator")} className="inline-flex h-13 items-center gap-2 rounded-xl border border-line-strong bg-surface/40 px-6 text-base font-semibold text-ink backdrop-blur transition-colors hover:border-ink-2">
              <PlayIcon size={16} /> Try the Aviator Simulator
            </button>
          </div>

          <dl className="mt-8 grid max-w-xl grid-cols-2 sm:mt-12 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
            {STATS.map((s) => (
              <div key={s.label} className="bg-bg/85 px-4 py-3 backdrop-blur sm:py-4">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">{s.label}</dt>
                <dd className={`mt-1 text-2xl font-bold sm:text-[28px] ${s.gold ? "gold-text" : "text-ink"}`}><CountUp to={s.to} suffix={s.suffix} /></dd>
              </div>
            ))}
          </dl>
        </div>

        {/* The sample card is decoration: phones go straight from the intro to the real fixtures. */}
        <div className="hidden lg:block"><HeroPreview /></div>
      </div>
    </section>
  );
}
