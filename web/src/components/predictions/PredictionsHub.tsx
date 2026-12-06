"use client";

import { useMemo, useRef, useState } from "react";
import { COMPETITIONS, SPORTS } from "@/data/mock";
import { useData } from "../DataContext";
import type { Competition, Fixture, SportId, Status } from "@/data/types";
import { useApp } from "../AppState";
import { FixtureCard } from "../fixtures/FixtureCard";
import { GolfCard } from "../fixtures/GolfCard";
import { Reveal, Tabs, useHydrated } from "../ui/client";
import { Flag } from "../ui/Flag";
import { CloseIcon, CrownIcon, SearchIcon, SportGlyph, StarIcon } from "../ui/Icons";
import { favouritesStore, useEntitlements, type LockReason } from "@/lib/entitlements";
import { CompLogo, SampleTag, SectionHeading, SPORT_VAR } from "../ui/primitives";
import { DateSelector } from "./DateSelector";
import { LeagueSidebar } from "./LeagueSidebar";
import { RightRail } from "./RightRail";
import { YourTeam } from "./YourTeam";
import { useAccount } from "@/lib/account";

type StatusFilter = "all" | Status;

/** Text a fixture can be found by: teams/players, competition, tournament and leaderboard names. */
function searchText(f: Fixture) {
  const comp = COMPETITIONS.find((c) => c.id === f.competitionId)?.name ?? "";
  return (f.kind === "match" ? `${f.home.name} ${f.away.name} ${comp}` : `${f.name} ${f.course} ${comp} ${f.leaderboard.map((p) => p.name).join(" ")}`).toLowerCase();
}

function exportCsv(fixtures: Fixture[]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [["kickoff", "sport", "competition", "event", "predicted", "pick", "confidence", "status"]];
  for (const f of fixtures) {
    if (f.kind === "match" && (f.gated || f.noPrediction)) continue;
    const comp = COMPETITIONS.find((c) => c.id === f.competitionId)?.name ?? "";
    rows.push([f.kickoff, f.sport, comp, f.kind === "match" ? `${f.home.name} v ${f.away.name}` : f.name,
      f.kind === "match" ? f.prediction.headline ?? `${f.prediction.score[0]}-${f.prediction.score[1]}` : String(f.prediction.score[0]), f.prediction.tag, `${f.prediction.confidencePct}%`, f.status]);
  }
  const blob = new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `predictarena-${fixtures[0]?.sport ?? "export"}.csv` });
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ------------------------------ LeagueGroup ------------------------------ */
function LeagueGroup({ comp, fixtures, fav, lockOf, onView }: { comp: Competition; fixtures: Fixture[]; fav: boolean; lockOf: (f: Fixture) => LockReason; onView: (f: Fixture) => void }) {
  return (
    <section id={`league-${comp.id}`} aria-labelledby={`lg-${comp.id}`} className="scroll-mt-[90px]">
      <header className="mb-3 flex items-center gap-3">
        <CompLogo short={comp.short} color={comp.color} size={32} logo={comp.logo} />
        <div className="min-w-0 flex-1">
          <h3 id={`lg-${comp.id}`} className="flex items-center gap-2 font-display text-base font-semibold text-ink">
            {comp.name}
            {fav && <StarIcon size={13} filled className="text-gold" aria-label="Favourite" />}
          </h3>
          <p className="flex items-center gap-1.5 text-xs text-muted"><Flag code={comp.country} />{fixtures[0].kind === "match" && fixtures[0].source === "live" ? fixtures[0].round.replace("Season ", "") : fixtures[0].round}</p>
        </div>
        <span className="tnum text-xs text-muted">{fixtures.length} {fixtures.length === 1 ? "event" : "events"}</span>
      </header>
      <div className="space-y-3">
        {fixtures.map((f) =>
          f.kind === "tournament" ? <GolfCard key={f.id} event={f} lockReason={lockOf(f)} onView={() => onView(f)} /> : <FixtureCard key={f.id} fixture={f} lockReason={lockOf(f)} onView={() => onView(f)} />,
        )}
      </div>
    </section>
  );
}

function SkeletonList() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading fixtures">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-2xl border border-line bg-surface p-5">
          <div className="skeleton mb-4 h-4 w-20 rounded-full" />
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3"><div className="skeleton h-9 w-9 rounded-full" /><div className="skeleton h-4 w-28 rounded" /></div>
            <div className="skeleton h-9 w-20 rounded-xl" />
            <div className="flex items-center gap-3"><div className="skeleton h-4 w-28 rounded" /><div className="skeleton h-9 w-9 rounded-full" /></div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------ banners ------------------------------ */
function LiveTag({ at }: { at: string | null }) {
  const when = at ? new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <span className="inline-flex items-center gap-2 self-start rounded-full border border-green/30 bg-green/[0.08] px-3 py-1 text-xs font-medium text-green-ink md:self-auto">
      <span className="h-1.5 w-1.5 rounded-full bg-green" />Real fixtures · model predictions{when && <span className="text-muted">· updated {when}</span>}
    </span>
  );
}

function PlanBanner({ sport, sportName, live }: { sport: SportId; sportName: string; live: boolean }) {
  const ent = useEntitlements();
  if (ent.status === "loading") return <div className="skeleton mb-4 h-[42px] rounded-xl" />;
  if (ent.paid)
    return (
      <div className="mb-4 flex items-center gap-2 rounded-xl border border-green/30 bg-green/[0.07] px-4 py-2.5 text-sm text-ink-2">
        <CrownIcon size={15} className="text-gold-ink" /><b className="text-ink">{ent.isTop ? "Premium" : "Pro"}</b> · unlimited predictions in all four sports
      </div>
    );
  const shell = "mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/30 bg-gold/[0.07] px-4 py-2.5 text-sm";
  if (!ent.user && live)
    return (
      <div role="status" className={shell}>
        <span className="text-ink-2"><b className="text-ink">Create a free account</b> to open 3 football predictions a day. Finished games show their prediction to everyone.</span>
        <span className="flex gap-3 text-xs font-semibold"><a href="/signup" className="text-gold-ink hover:underline">Sign up free →</a><a href="/login" className="text-ink-2 hover:underline">Log in</a></span>
      </div>
    );
  return (
    <div role="status" className={shell}>
      {sport === "football" ? (
        <span className="flex items-center gap-2 text-ink-2">
          <span className="flex gap-1" aria-hidden>{Array.from({ length: ent.limit }, (_, i) => <span key={i} className={`h-2 w-5 rounded-full transition-colors ${i < ent.left ? "bg-gold" : "bg-line-strong"}`} />)}</span>
          {ent.left > 0
            ? <span><b className="tnum text-ink">{ent.left} of {ent.limit}</b> free predictions left today. Open a card to use one.</span>
            : <span><b className="text-ink">No free predictions left today.</b> The ones you opened stay unlocked.</span>}
        </span>
      ) : (
        <span className="text-ink-2"><b className="text-ink">{sportName} is on Pro and Premium.</b> The free plan covers football.</span>
      )}
      <a href="#pricing" className="text-xs font-semibold text-gold-ink hover:underline">Go unlimited →</a>
    </div>
  );
}

/* ------------------------------ JSON-LD ------------------------------ */
function JsonLd({ fixtures }: { fixtures: Fixture[] }) {
  const data = fixtures.map((f) => ({
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: f.kind === "match" ? `${f.home.name} vs ${f.away.name}` : f.name,
    sport: SPORTS.find((s) => s.id === f.sport)?.name,
    startDate: f.kickoff,
    eventStatus: "https://schema.org/EventScheduled",
    ...(f.kind === "match" && f.source === "live" ? { url: `/match/${f.id}` } : {}),
    ...(f.kind === "match" ? (f.info.venue ? { location: { "@type": "Place", name: f.info.venue, address: f.info.city } } : {}) : { location: { "@type": "Place", name: f.course, address: f.location } }),
    ...(f.kind === "match" && f.sport !== "tennis"
      ? { homeTeam: { "@type": "SportsTeam", name: f.home.name }, awayTeam: { "@type": "SportsTeam", name: f.away.name } }
      : f.kind === "match" ? { competitor: [{ "@type": "Person", name: f.home.name }, { "@type": "Person", name: f.away.name }] } : {}),
  }));
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}

/* ------------------------------ Hub ------------------------------ */
export function PredictionsHub() {
  const { now, sport, setSport, query, setQuery, openCheckout, day, setDay } = useApp();
  const ent = useEntitlements();
  const data = useData();
  const favTeam = useAccount().user?.favourite ?? null;
  const [favList, setFavList] = favouritesStore.use();
  const favs = useMemo(() => new Set(favList), [favList]);
  const [favOnly, setFavOnly] = useState(false);
  const hydrated = useHydrated();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [highOnly, setHighOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Brief skeleton on every data swap, the way the live app will behave while fetching. */
  const swap = (fn: () => void) => {
    fn();
    setLoading(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLoading(false), 320);
  };

  const base = useMemo(() => (hydrated ? data.fixtures(sport, day, now) : []), [hydrated, data, sport, day, now]);
  const all = useMemo(() => base.map(ent.resolve), [base, ent.resolve]);
  const live = data.isLive(sport);
  const q = query.trim().toLowerCase();
  const visible = useMemo(() => all.filter((f) =>
    (status === "all" || f.status === status) &&
    (!highOnly || f.prediction.confidence === "High") &&
    (!favOnly || favs.has(f.competitionId)) &&
    (!q || searchText(f).includes(q)),
  ), [all, status, highOnly, favOnly, favs, q]);

  const comps = data.competitions(sport);
  // The member's team: its match leads its league, and that league leads the list.
  const isMine = (f: Fixture) => !!favTeam && f.kind === "match" && f.sport === favTeam.sport && (f.home.id === favTeam.key || f.away.id === favTeam.key);
  const groups = comps
    .map((c) => ({ comp: c, fixtures: visible.filter((f) => f.competitionId === c.id).sort((a, b) => Number(isMine(b)) - Number(isMine(a))) }))
    .filter((g) => g.fixtures.length)
    .sort((a, b) => Number(isMine(b.fixtures[0])) - Number(isMine(a.fixtures[0])) || Number(favs.has(b.comp.id)) - Number(favs.has(a.comp.id)));
  const counts = comps.map((c) => ({ comp: c, count: visible.filter((f) => f.competitionId === c.id).length }));
  const liveCount = all.filter((f) => f.status === "live").length;

  const toggleFav = (id: string) => setFavList((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const sportName = SPORTS.find((s) => s.id === sport)!.name;
  const filtersOn = status !== "all" || highOnly || favOnly || !!q;
  const clearFilters = () => swap(() => { setStatus("all"); setHighOnly(false); setFavOnly(false); setQuery(""); });
  const jump = (id: string) => document.getElementById(`league-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <section id="predictions" aria-labelledby="pred-h" className="relative py-12 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <Reveal><SectionHeading eyebrow="Predictions Hub" title={<span id="pred-h">Every fixture, read by the model</span>} sub="Pick a sport and a day. Each card shows the predicted score, how confident the model is, and the reasoning behind it." /></Reveal>
          {hydrated && (live ? <LiveTag at={data.updatedAt} /> : <SampleTag />)}
        </div>

        {/* Controls */}
        <div className="mt-10 space-y-4 rounded-2xl border border-line bg-surface/60 p-3 backdrop-blur sm:p-4">
          <div role="group" aria-label="Sport" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
            {SPORTS.map((s) => {
              const active = s.id === sport;
              return (
                <button key={s.id} aria-pressed={active} onClick={() => swap(() => setSport(s.id as SportId))}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-all ${active ? "text-ink" : "border-line text-muted hover:border-line-strong hover:text-ink"}`}
                  style={active ? { borderColor: SPORT_VAR[s.id], background: `color-mix(in oklab, ${SPORT_VAR[s.id]} 18%, transparent)` } : undefined}>
                  <SportGlyph sport={s.id} size={17} style={{ color: SPORT_VAR[s.id] }} />{s.name}
                </button>
              );
            })}
          </div>
          <DateSelector value={day} onChange={(d) => swap(() => setDay(d))} now={now} />
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative min-w-0 flex-1 basis-60">
              <span className="sr-only">Search teams, players or competitions</span>
              <SearchIcon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${sportName.toLowerCase()} teams, players, competitions`}
                className="h-10 w-full rounded-xl border border-line bg-bg/50 pl-9 pr-9 text-sm text-ink outline-none placeholder:text-muted focus:border-blue" />
              {query && <button onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink"><CloseIcon size={14} /></button>}
            </label>
            <button aria-pressed={favOnly} onClick={() => swap(() => setFavOnly((v) => !v))}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition-colors ${favOnly ? "border-gold/50 bg-gold/10 text-gold-ink" : "border-line text-muted hover:text-ink"}`}>
              <StarIcon size={15} filled={favOnly} /> Favourites
            </button>
            <button onClick={() => (ent.isTop ? exportCsv(visible) : openCheckout("premium"))} disabled={ent.isTop && !visible.length}
              title={ent.isTop ? "Download the fixtures shown as CSV" : "Data export is a Premium feature"}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium text-muted hover:text-ink disabled:opacity-40">
              {!ent.isTop && <CrownIcon size={14} className="text-gold-ink" />} Export CSV
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs idPrefix="status" label="Status" value={status} onChange={(v) => swap(() => setStatus(v))}
              tabs={[{ id: "all", label: "All" }, { id: "live", label: <span className="inline-flex items-center gap-1.5">Live{liveCount > 0 && <span className="tnum rounded-full bg-red/15 px-1.5 text-[11px] text-red">{liveCount}</span>}</span> }, { id: "upcoming", label: "Upcoming" }, { id: "finished", label: "Finished" }]} />
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ink-2">
              <span>High confidence only</span>
              <button role="switch" aria-checked={highOnly} onClick={() => swap(() => setHighOnly((h) => !h))} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${highOnly ? "bg-green" : "bg-line-strong"}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${highOnly ? "translate-x-[22px]" : "translate-x-0.5"}`} />
              </button>
            </label>
          </div>
        </div>

        {/* Layout */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[272px_minmax(0,1fr)] xl:grid-cols-[272px_minmax(0,1fr)_300px]">
          <LeagueSidebar items={counts} favourites={favs} onToggleFav={toggleFav} onJump={jump} />

          <div className="min-w-0">
            {hydrated && <YourTeam />}
            {hydrated && <PlanBanner sport={sport} sportName={sportName} live={live} />}

            {!hydrated || loading ? (
              <SkeletonList />
            ) : groups.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                <p className="font-display text-lg font-semibold text-ink">{q ? `No ${sportName.toLowerCase()} results for “${query.trim()}”` : "Nothing matches these filters"}</p>
                <p className="mt-1 text-sm text-muted">{favOnly && !q ? "None of your favourite competitions play on this day. " : ""}Try another status or day, or clear the filters.</p>
                {filtersOn && <button onClick={clearFilters} className="mt-4 rounded-xl border border-line-strong px-4 py-2 text-sm font-semibold text-ink hover:border-ink-2">Clear filters</button>}
              </div>
            ) : (
              <div key={`${sport}-${day}-${status}-${highOnly}-${favOnly}`} className="animate-[fadeIn_.35s_ease] space-y-8">
                {groups.map((g) => <LeagueGroup key={g.comp.id} comp={g.comp} fixtures={g.fixtures} fav={favs.has(g.comp.id)} lockOf={ent.lockReason} onView={ent.registerView} />)}
              </div>
            )}
            {hydrated && <JsonLd fixtures={visible} />}
          </div>

          <RightRail />
        </div>
      </div>
    </section>
  );
}
