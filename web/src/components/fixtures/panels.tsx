import type { Absence, H2HMeeting, Lineup, MarketGroup, MatchFixture, StandingRow } from "@/data/types";
import { Bar, TeamBadge, FormDots, ConfidenceMeter } from "../ui/primitives";
import { CardRedIcon, InjuryIcon, QuestionIcon, TargetIcon } from "../ui/Icons";

/* ------------------------------ MarketsTable ------------------------------ */
export function MarketsTable({ markets }: { markets: MarketGroup[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {markets.map((m) => {
        // Highlight the likeliest option only where the options exclude each other (they add up to 100%).
        const exclusive = Math.abs(m.rows.reduce((a, r) => a + r.pct, 0) - 100) <= 2;
        const max = exclusive ? Math.max(...m.rows.map((r) => r.pct)) : -1;
        return (
          <div key={m.title} className="rounded-xl border border-line bg-bg/40 p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">{m.title}</p>
              {m.estimated && <span className="shrink-0 rounded-md border border-line px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">Estimate</span>}
            </div>
            <ul className="space-y-2">
              {m.rows.map((r) => (
                <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                  <span className="truncate text-sm text-ink-2">{r.label}</span>
                  <span className={`tnum text-sm font-semibold ${r.pct === max ? "text-ink" : "text-ink-2"}`}>{r.pct}%</span>
                  <span className="col-span-2"><Bar pct={r.pct} label={r.label} color={r.pct === max ? "var(--color-green)" : "var(--color-blue)"} /></span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <div className="space-y-1 text-[11px] text-muted sm:col-span-2">
        {markets.some((m) => m.estimated) && (
          <p><span className="font-semibold text-ink-2">Estimate:</span> worked out from the model&apos;s goal predictions rather than a model trained for that market, so treat it as a guide.</p>
        )}
        <p>Model probabilities only. PredictArena shows no bookmaker odds and takes no bets.</p>
      </div>
    </div>
  );
}

/* ------------------------------ StandingsMini ------------------------------ */
const TAG_STYLE: Record<NonNullable<StandingRow["tag"]>, string> = {
  UCL: "bg-blue/15 text-blue-ink", UEL: "bg-[#f59e0b]/15 text-[#f59e0b]", UECL: "bg-green/15 text-green-ink", REL: "bg-red/15 text-red", PO: "bg-draw/20 text-ink-2",
};
export function StandingsMini({ rows, variant = "football", compact = false }: { rows?: StandingRow[]; variant?: "football" | "basketball"; compact?: boolean }) {
  if (!rows) return <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">Cup tie: no shared league table. Each club&apos;s division form is shown on the card (position = place in their own league).</p>;
  const cols = variant === "football" ? (compact ? ["P", "W", "D", "L", "Pts"] : ["P", "W", "D", "L", "GF", "GA", "Pts"]) : (compact ? ["GP", "W", "L", "Pct"] : ["GP", "W", "L", "Pct", "PF", "PA"]);
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className={`w-full text-sm ${compact ? "" : "min-w-[460px]"}`}>
        <caption className="sr-only">League table excerpt</caption>
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-muted">
            <th scope="col" className="w-10 py-2 pl-2 font-semibold">Pos</th>
            <th scope="col" className="py-2 font-semibold">Team</th>
            {cols.map((c) => <th key={c} scope="col" className="py-2 text-right font-semibold last:pr-2">{c}</th>)}
          </tr>
        </thead>
        <tbody className="tnum">
          {rows.map((r) => (
            <tr key={r.short} className={`border-t border-line ${r.highlight ? "bg-blue/[0.07]" : ""}`}>
              <td className="py-2 pl-2 text-muted">{r.pos}</td>
              <td className="py-2">
                <span className="flex items-center gap-2 font-sans">
                  <TeamBadge short={r.short} color={r.color} size={20} logo={r.logo} />
                  <span className={`truncate ${r.highlight ? "font-semibold text-ink" : "text-ink-2"}`}>{r.team}</span>
                  {r.tag && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${TAG_STYLE[r.tag]}`}>{r.tag}</span>}
                </span>
              </td>
              {(variant === "football"
                ? (compact ? [r.p, r.w, r.d, r.l, r.pts] : [r.p, r.w, r.d, r.l, r.gf, r.ga, r.pts])
                : (compact ? [r.p, r.w, r.l, (r.pts / 1000).toFixed(3).replace(/^0/, "")] : [r.p, r.w, r.l, (r.pts / 1000).toFixed(3).replace(/^0/, ""), r.gf, r.ga])
              ).map((v, i, arr) => (
                <td key={i} className={`py-2 text-right last:pr-2 ${i === arr.length - 1 && variant === "football" ? "font-bold text-ink" : "text-ink-2"}`}>{typeof v === "number" && Number.isNaN(v) ? "—" : v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {variant === "football" && rows.some((r) => r.tag) && <p className="mt-2 text-[11px] text-muted">UCL Champions League places · UEL Europa League · UECL Conference League · REL relegation (by current position)</p>}
    </div>
  );
}

/* ------------------------------ LineupPitch ------------------------------ */
const ABS_ICON = {
  injury: <InjuryIcon size={14} className="text-red" />,
  suspension: <CardRedIcon size={14} className="text-red" />,
  doubtful: <QuestionIcon size={14} className="text-gold-ink" />,
};
function AbsenceList({ items }: { items: Absence[] }) {
  if (!items.length) return <p className="text-xs text-muted">No reported absences.</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((a) => (
        <li key={a.name} className="flex items-center gap-2 text-xs">
          <span aria-label={a.kind}>{ABS_ICON[a.kind]}</span>
          <span className="font-medium text-ink-2">{a.name}</span>
          <span className="text-muted">· {a.note}</span>
        </li>
      ))}
    </ul>
  );
}
export function LineupPitch({ fixture }: { fixture: MatchFixture }) {
  const l = fixture.lineups!;
  const sides: [Lineup, string, string][] = [[l.home, fixture.home.color, fixture.home.name], [l.away, fixture.away.color, fixture.away.name]];
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-xl border border-line bg-[#0f3b25]">
        <svg viewBox="0 0 100 64" className="block w-full" role="img" aria-label={`Predicted line-ups: ${fixture.home.name} ${l.home.formation}, ${fixture.away.name} ${l.away.formation}`}>
          {Array.from({ length: 10 }, (_, i) => <rect key={i} x={i * 10} width="10" height="64" fill={i % 2 ? "#114329" : "#0f3b25"} />)}
          <g fill="none" stroke="rgba(255,255,255,.35)" strokeWidth=".35">
            <rect x="2" y="2" width="96" height="60" /><path d="M50 2v60" /><circle cx="50" cy="32" r="7" />
            <rect x="2" y="17" width="12" height="30" /><rect x="86" y="17" width="12" height="30" /><rect x="2" y="25" width="4.5" height="14" /><rect x="93.5" y="25" width="4.5" height="14" />
          </g>
          {sides.map(([lu, color], si) =>
            lu.players.map((p) => {
              const x = 2 + (p.x / 100) * 96, y = 2 + (p.y / 100) * 60;
              return (
                <g key={`${si}-${p.num}`}>
                  <circle cx={x} cy={y} r="2.6" fill={p.pos === "GK" ? "#F2C14E" : color} stroke="rgba(255,255,255,.85)" strokeWidth=".4" />
                  <text x={x} y={y + 0.9} textAnchor="middle" fontSize="2.3" fontWeight="700" fill={p.pos === "GK" ? "#2A1C00" : "#fff"} fontFamily="var(--font-mono)">{p.num}</text>
                  <text x={x} y={y + 5.4} textAnchor="middle" fontSize="1.9" fill="rgba(255,255,255,.85)" className="hidden sm:inline">{p.name.split(" ").slice(-1)[0]}</text>
                </g>
              );
            }),
          )}
        </svg>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {sides.map(([lu, color, name]) => (
          <div key={name} className="rounded-xl border border-line bg-bg/40 p-3.5">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink"><span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />{name}</p>
            <p className="mt-1 text-xs text-muted">Coach <span className="text-ink-2">{lu.coach}</span> · Formation <span className="tnum text-ink-2">{lu.formation}</span></p>
            <p className="mb-2 mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Absences</p>
            <AbsenceList items={lu.absences} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ H2H + Info ------------------------------ */
export function H2HList({ meetings }: { meetings: H2HMeeting[] }) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-bg/40">
      {!meetings.length && <li className="px-3 py-3 text-sm text-muted">No recent meetings in our data.</li>}
      {meetings.map((m, i) => (
        <li key={i} className="grid grid-cols-[72px_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 py-2 text-sm">
          <span className="tnum text-xs text-muted">{new Date(m.date).toLocaleDateString([], { month: "short", year: "numeric" })}</span>
          <span className={`truncate text-right ${m.winner === "home" ? "font-semibold text-ink" : "text-ink-2"}`}>{m.home}</span>
          <span className="tnum rounded-md bg-surface-2 px-2 py-0.5 text-xs font-semibold text-ink">{m.score}</span>
          <span className={`truncate ${m.winner === "away" ? "font-semibold text-ink" : "text-ink-2"}`}>{m.away}</span>
        </li>
      ))}
    </ul>
  );
}

export function InfoPanel({ fixture }: { fixture: MatchFixture }) {
  const i = fixture.info;
  const items = ([
    ["Competition", i.competition], ["Venue", i.venue], ["City", i.city], ["Surface", i.surface], [fixture.sport === "football" ? "Referee" : "Officials", i.referee],
    [fixture.source === "live" ? "Season" : "Round", fixture.source === "live" ? fixture.round.replace("Season ", "") : fixture.round],
    ["Kick-off", fixture.source === "live" ? new Date(fixture.kickoff).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : undefined],
    ["Model", i.model],
  ] as [string, string | undefined][]).filter((x): x is [string, string] => !!x[1]);
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <dl className="grid grid-cols-2 gap-2 self-start">
        {items.map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line bg-bg/40 p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">{k}</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <div>
        {fixture.sport === "basketball" && fixture.source === "live" ? (
          <>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Recent form · last 5</p>
            <div className="grid gap-2">{[fixture.home, fixture.away].map((s) => <div key={s.id} className="flex items-center justify-between rounded-xl border border-line bg-bg/40 px-3 py-2.5 text-sm"><span className="truncate text-ink-2">{s.name}{s.record && <span className="tnum ml-2 text-xs text-muted">{s.record}</span>}</span><FormDots form={s.form} label={s.name} /></div>)}</div>
          </>
        ) : (
          <>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Head-to-head · last 5 meetings</p>
            <H2HList meetings={i.h2h} />
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------ Prediction panel ------------------------------ */
/** "My prediction": the facts behind the call in plain words, then the call itself. */
export function MyPredictionBlock({ fixture }: { fixture: MatchFixture }) {
  const p = fixture.prediction;
  // Sample data (tennis, golf) has no structured call: its write-up and tag stand in.
  const reasons = p.myPick?.reasons.join(" ") ?? p.analysis;
  const picks = p.myPick?.picks ?? [{ kind: "tag", label: p.tag, pct: p.confidencePct }];
  return (
    <section aria-label="My prediction" className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">My prediction</p>
      {reasons && <p className="text-sm leading-relaxed text-ink-2">{reasons}</p>}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-green/30 bg-green/[0.07] p-3">
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-green-ink"><TargetIcon size={15} aria-hidden />My call</span>
        {picks.map((x, i) => (
          <span key={x.label} className="inline-flex items-center gap-2">
            {i > 0 && <span className="text-xs text-muted" aria-hidden>+</span>}
            <span className="inline-flex items-baseline gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1">
              <b className="text-sm font-semibold text-ink">{x.label}</b>
              <span className="tnum text-xs text-muted">{x.pct}%{x.estimate ? " · est." : ""}</span>
            </span>
          </span>
        ))}
      </div>
    </section>
  );
}

export function ProbabilityBars({ rows }: { rows: { label: string; pct: number }[] }) {
  const max = Math.max(...rows.map((r) => r.pct));
  return (
    <ul className="grid gap-2 sm:grid-cols-3">
      {rows.map((r) => (
        <li key={r.label} className={`rounded-xl border p-3 ${r.pct === max ? "border-green/40 bg-green/[0.06]" : "border-line bg-bg/40"}`}>
          <p className="truncate text-xs text-muted">{r.label}</p>
          <p className={`tnum mt-0.5 text-xl font-bold ${r.pct === max ? "text-ink" : "text-ink-2"}`}>{r.pct}%</p>
          <Bar pct={r.pct} label={r.label} color={r.pct === max ? "var(--color-green)" : "var(--color-blue)"} />
        </li>
      ))}
    </ul>
  );
}

export function PredictionPanel({ fixture, full = false }: { fixture: MatchFixture; full?: boolean }) {
  const f = fixture;
  const p = f.prediction;
  const tone = p.tag === "Draw" ? "bg-draw/20 text-ink-2" : p.tag.includes("Over") || p.tag === "BTTS" ? "bg-blue/15 text-blue-ink" : "bg-green/15 text-green-ink";
  return (
    <div className="space-y-4">
      {!full && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-bg/40 p-3">
          <span className="tnum rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-display text-xl font-bold text-ink" aria-label={p.headline ? `Win chance ${p.headline}` : `Predicted score ${p.score[0]} to ${p.score[1]}`}>
            {p.headline ?? (f.sport === "basketball" ? `${p.score[0]}–${p.score[1]}` : `${p.score[0]} – ${p.score[1]}`)}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted">{p.headline ? "Win chance" : f.sport === "tennis" ? "Predicted sets" : "Likely score"}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2"><span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{p.tag}</span><ConfidenceMeter level={p.confidence} pct={p.confidencePct} /></p>
          </div>
        </div>
      )}
      <MyPredictionBlock fixture={f} />
      {p.probs && <ProbabilityBars rows={p.probs} />}
      {f.basketball && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Quarter projection</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[360px] text-sm tnum">
              <thead><tr className="text-[11px] text-muted"><th className="py-1.5 text-left font-semibold">Team</th>{["Q1", "Q2", "Q3", "Q4", "Final"].map((q) => <th key={q} className="py-1.5 text-right font-semibold">{q}</th>)}</tr></thead>
              <tbody>
                {[f.home, f.away].map((s, si) => (
                  <tr key={s.id} className="border-t border-line">
                    <td className="py-1.5 font-sans font-medium text-ink">{s.short}</td>
                    {f.basketball!.quarters.map((q, qi) => <td key={qi} className="py-1.5 text-right text-ink-2">{q[si]}</td>)}
                    <td className="py-1.5 text-right font-bold text-ink">{f.prediction.score[si]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {f.tennis && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-lg bg-surface-2 px-2.5 py-1.5 text-ink-2">Surface: <b className="text-ink">{f.tennis.surface}</b></span>
          <span className="rounded-lg bg-surface-2 px-2.5 py-1.5 text-ink-2">Best of {f.tennis.bestOf}</span>
          <span className="rounded-lg bg-surface-2 px-2.5 py-1.5 text-ink-2">H2H <b className="tnum text-ink">{f.tennis.h2hRecord[0]}–{f.tennis.h2hRecord[1]}</b></span>
        </div>
      )}
      {f.source !== "live" && <a href="#predictions" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-ink hover:underline">Read full preview →</a>}
    </div>
  );
}

/* ------------------------------ Basketball players ------------------------------ */
export function PlayersPanel({ fixture }: { fixture: MatchFixture }) {
  const b = fixture.basketball!;
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="overflow-x-auto">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Key players · projected</p>
        <table className="w-full min-w-[320px] text-sm tnum">
          <thead><tr className="text-[11px] text-muted"><th className="py-1.5 text-left font-semibold">Player</th><th className="text-right font-semibold">PTS</th><th className="text-right font-semibold">REB</th><th className="text-right font-semibold">AST</th></tr></thead>
          <tbody>
            {b.keyPlayers.map((p) => (
              <tr key={p.name + p.team} className="border-t border-line">
                <td className="py-1.5 font-sans text-ink">{p.name} <span className="text-xs text-muted">{p.team}</span></td>
                <td className="text-right font-semibold text-ink">{p.pts}</td><td className="text-right text-ink-2">{p.reb}</td><td className="text-right text-ink-2">{p.ast}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Injury report</p>
        <div className="rounded-xl border border-line bg-bg/40 p-3.5"><AbsenceList items={b.injuries} /></div>
      </div>
    </div>
  );
}

/* ------------------------------ Tennis stats ------------------------------ */
export function TennisStatsPanel({ fixture }: { fixture: MatchFixture }) {
  const t = fixture.tennis!;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-semibold text-muted">
        <span>{fixture.home.name}</span><span>Serve &amp; return · season</span><span>{fixture.away.name}</span>
      </div>
      <ul className="space-y-3">
        {t.stats.map((s) => {
          const total = s.home + s.away || 1;
          return (
            <li key={s.label}>
              <div className="mb-1 flex justify-between text-sm"><span className="tnum font-semibold text-ink">{s.home}{s.unit}</span><span className="text-xs text-muted">{s.label}</span><span className="tnum font-semibold text-ink">{s.away}{s.unit}</span></div>
              <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                <span className="rounded-l-full bg-green" style={{ width: `${(s.home / total) * 100}%` }} />
                <span className="rounded-r-full bg-blue" style={{ width: `${(s.away / total) * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <div className="grid grid-cols-2 gap-3 text-xs">
        {[fixture.home, fixture.away].map((s) => (
          <div key={s.id} className="rounded-xl border border-line bg-bg/40 p-3"><p className="mb-1.5 text-muted">Recent form</p><FormDots form={s.form} label={s.name} /></div>
        ))}
      </div>
    </div>
  );
}
