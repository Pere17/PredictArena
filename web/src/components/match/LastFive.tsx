"use client";

import type { LastGame, MatchFixture, Side } from "@/data/types";
import { TeamBadge } from "../ui/primitives";

const TONE = { W: "bg-green", D: "bg-draw", L: "bg-red" } as const;
const WORD = { W: "Win", D: "Draw", L: "Loss" } as const;

function TeamGames({ side, games, sport }: { side: Side; games: LastGame[]; sport: MatchFixture["sport"] }) {
  const tally = games.reduce((t, g) => { t[g.gf > g.ga ? "W" : g.gf === g.ga ? "D" : "L"]++; return t; }, { W: 0, D: 0, L: 0 });
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
          <TeamBadge short={side.short} color={side.color} size={22} logo={side.logo} />
          <span className="truncate">{side.name}</span>
        </h3>
        {games.length > 0 && (
          <span className="tnum shrink-0 text-xs text-muted">
            {sport === "basketball" ? `${tally.W}W ${tally.L}L` : `${tally.W}W ${tally.D}D ${tally.L}L`}
          </span>
        )}
      </div>
      {games.length === 0 ? <p className="text-sm text-muted">No recent results.</p> : (
        <ol className="divide-y divide-line/60 rounded-xl border border-line">
          {games.map((g) => {
            const r = g.gf > g.ga ? "W" : g.gf === g.ga ? "D" : "L";
            const date = new Date(`${g.date}T12:00:00Z`).toLocaleDateString([], { day: "numeric", month: "short" });
            return (
              <li key={g.date + g.opp} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md text-[11px] font-bold text-black/75 ${TONE[r]}`} aria-hidden>{r}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">
                    <span className="sr-only">{WORD[r]}, </span>
                    <span className="text-muted">{g.venue === "H" ? "vs" : "at"}</span> {g.opp}
                  </span>
                  <span className="text-[11px] text-muted">{date} · {g.venue === "H" ? "Home" : "Away"}</span>
                </span>
                <span className="tnum shrink-0 font-semibold text-ink">{g.gf}–{g.ga}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** Each side's last 5 games before this fixture, newest first. Scores are shown from that team's side. */
export function LastFive({ fixture: f }: { fixture: MatchFixture }) {
  const l = f.info.last5;
  if (!l) return <p className="text-sm text-muted">Recent results will appear after the next data update.</p>;
  return (
    <div className="space-y-5">
      <TeamGames side={f.home} games={l.home} sport={f.sport} />
      <TeamGames side={f.away} games={l.away} sport={f.sport} />
      <p className="text-[11px] text-muted">Newest first. Scores are shown with that team&apos;s {f.sport === "basketball" ? "points" : "goals"} first{f.sport === "basketball" ? "" : "; league matches only"}.</p>
    </div>
  );
}
