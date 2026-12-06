"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAccount } from "@/lib/account";
import { useApp } from "../AppState";
import { useData } from "../DataContext";
import { FavouriteTeamDialog } from "../account/FavouriteTeamDialog";
import { findTeam, teamGroups } from "../account/teams";
import { TeamBadge } from "../ui/primitives";
import { ArrowRight, ExternalIcon, StarIcon } from "../ui/Icons";

interface Game { id: string; at: string; done: boolean; home: boolean; opp: string; score: [number, number] | null }

const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** The member's team: next match, last result and latest headline, above the predictions. */
export function YourTeam() {
  const acc = useAccount();
  const { now } = useApp();
  const { feed } = useData();
  const [editing, setEditing] = useState(false);
  const fav = acc.user?.favourite ?? null;
  const team = useMemo(() => findTeam(teamGroups(feed), fav), [feed, fav]);

  const { next, last, story } = useMemo(() => {
    if (!feed || !fav) return { next: null, last: null, story: null };
    const games: Game[] = fav.sport === "football"
      ? feed.football.fixtures.filter((f) => f.homeKey === fav.key || f.awayKey === fav.key).map((f) => {
          const home = f.homeKey === fav.key;
          return { id: f.id, at: f.kickoff, done: f.status === "FINISHED" || f.status === "AWARDED", home, opp: home ? f.away : f.home, score: f.score };
        })
      : feed.nba.games.filter((g) => g.home === fav.key || g.away === fav.key).map((g) => {
          const home = g.home === fav.key;
          return { id: g.id, at: g.tipoff, done: g.status === "final", home, opp: home ? g.away : g.home, score: g.score };
        });
    const t = now.getTime();
    const next = games.filter((g) => !g.done && Date.parse(g.at) > t - 3 * 3600e3).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0] ?? null;
    const last = games.filter((g) => g.done && g.score).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] ?? null;
    const story = (feed.news ?? []).filter((n) => (n.headlineTeams ?? n.teams).includes(fav.key)).sort((a, b) => Date.parse(b.published) - Date.parse(a.published))[0] ?? null;
    return { next, last, story };
  }, [feed, fav, now]);

  if (acc.status !== "user" || !acc.user) return null;
  const dialog = <FavouriteTeamDialog open={editing} onClose={() => setEditing(false)} />;

  if (!team) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong px-4 py-2.5 text-sm">
        <span className="flex items-center gap-2 text-ink-2"><StarIcon size={15} className="text-gold-ink" />Pick your favourite team to see their matches and news first.</span>
        <button type="button" onClick={() => setEditing(true)} className="text-xs font-semibold text-blue-ink hover:underline">Pick a team →</button>
        {dialog}
      </div>
    );
  }

  const result = last?.score && (() => {
    const [us, them] = last.home ? last.score : [last.score[1], last.score[0]];
    return { letter: us > them ? "W" : us < them ? "L" : "D", us, them };
  })();
  const tone = { W: "bg-green/15 text-green-ink", D: "bg-draw/20 text-ink-2", L: "bg-red/15 text-red" } as const;

  return (
    <section aria-labelledby="your-team-h" className="mb-4 rounded-2xl border border-gold/30 bg-gradient-to-r from-gold/[0.08] to-transparent p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <TeamBadge short={team.short} color={team.color} logo={team.logo} size={40} />
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-gold-ink"><StarIcon size={11} filled />Your team</p>
            <h3 id="your-team-h" className="truncate font-display text-base font-semibold text-ink">{team.label}<span className="ml-2 text-xs font-normal text-muted">{team.league}</span></h3>
          </div>
        </div>

        <dl className="flex min-w-0 flex-1 flex-wrap gap-x-6 gap-y-2 text-sm">
          <div className="min-w-0">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">Next</dt>
            <dd className="text-ink-2">
              {next ? (
                <Link href={`/match/${next.id}`} prefetch={false} className="group inline-flex items-center gap-1 font-medium text-ink hover:underline">
                  {next.home ? "vs" : "at"} {next.opp}<span className="font-normal text-muted"> · {when(next.at)}</span>
                  <ArrowRight size={13} className="text-blue-ink" aria-hidden />
                </Link>
              ) : <span className="text-muted">No fixture in the next few days</span>}
            </dd>
          </div>
          {result && last && (
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">Last</dt>
              <dd className="flex items-center gap-1.5 text-ink-2">
                <span className={`rounded px-1.5 text-[11px] font-bold ${tone[result.letter as keyof typeof tone]}`} aria-label={{ W: "Won", D: "Drew", L: "Lost" }[result.letter]}>{result.letter}</span>
                <span className="tnum font-medium text-ink">{result.us}–{result.them}</span> {last.home ? "vs" : "at"} {last.opp}
              </dd>
            </div>
          )}
        </dl>

        <button type="button" onClick={() => setEditing(true)} className="ml-auto rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink-2 hover:border-line-strong hover:text-ink">Change team</button>
      </div>
      {story && (
        <a href={story.url} target="_blank" rel="noopener noreferrer" className="group mt-3 flex items-start gap-2 border-t border-gold/20 pt-3 text-sm">
          <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">News</span>
          <span className="min-w-0 flex-1 text-ink-2 group-hover:text-ink group-hover:underline">{story.title}<span className="text-muted"> · {story.source}</span></span>
          <ExternalIcon size={13} className="mt-1 shrink-0 text-muted" aria-hidden /><span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
      {dialog}
    </section>
  );
}
