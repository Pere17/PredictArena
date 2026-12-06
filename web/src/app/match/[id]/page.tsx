import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/SiteShell";
import { MatchView } from "@/components/match/MatchView";
import { getPublicFeed } from "@/lib/server/cached";
import type { PublicFeed } from "@/data/feed-types";

function find(feed: PublicFeed | null, id: string) {
  if (!feed) return null;
  if (id.startsWith("fb-")) {
    const f = feed.football.fixtures.find((x) => x.id === id);
    return f ? { home: f.home, away: f.away, kickoff: f.kickoff, comp: feed.football.leagues[f.league]?.name ?? "Football", sport: "Football", team: true } : null;
  }
  const g = feed.nba.games.find((x) => x.id === id);
  return g ? { home: g.home, away: g.away, kickoff: g.tipoff, comp: "NBA", sport: "Basketball", team: true } : null;
}

export async function generateMetadata({ params }: PageProps<"/match/[id]">): Promise<Metadata> {
  const { id } = await params;
  const m = find(await getPublicFeed(), id);
  if (!m) return { title: "Match not found · PredictArena" };
  const title = `${m.home} vs ${m.away} prediction · ${m.comp} · PredictArena`;
  const description = `Model prediction for ${m.home} vs ${m.away} (${m.comp}): win probabilities, the reasons behind the pick, form, head-to-head and the league table.`;
  return { title, description, openGraph: { title, description, type: "article" }, alternates: { canonical: `/match/${id}` } };
}

/** Narrow the feed to what this page needs, so the page stays small. */
function slice(feed: PublicFeed, id: string): PublicFeed {
  const fx = feed.football.fixtures.filter((f) => f.id === id);
  const leagues = Object.fromEntries(Object.entries(feed.football.leagues).filter(([k]) => fx.some((f) => f.league === k)));
  const games = feed.nba.games.filter((g) => g.id === id);
  const teams = new Set([...fx.flatMap((f) => [f.homeKey, f.awayKey]), ...games.flatMap((g) => [g.home, g.away])]);
  const news = (feed.news ?? []).filter((n) => n.teams.some((t) => teams.has(t))).slice(0, 6);
  return { ...feed, news, football: { leagues, fixtures: fx }, nba: { standings: id.startsWith("nba-") ? feed.nba.standings : [], games } };
}

async function Content({ id }: { id: string }) {
  const feed = await getPublicFeed();
  const m = find(feed, id);
  if (!feed || !m) notFound();
  const ld = {
    "@context": "https://schema.org", "@type": "SportsEvent", name: `${m.home} vs ${m.away}`, sport: m.sport, startDate: m.kickoff,
    eventStatus: "https://schema.org/EventScheduled", superEvent: { "@type": "SportsOrganization", name: m.comp },
    homeTeam: { "@type": "SportsTeam", name: m.home }, awayTeam: { "@type": "SportsTeam", name: m.away },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <MatchView feed={slice(feed, id)} id={id} title={`${m.home} vs ${m.away}`} competition={m.comp} kickoff={m.kickoff} />
    </>
  );
}

export default function MatchPage({ params }: PageProps<"/match/[id]">) {
  return (
    <SiteShell>
      <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-16 sm:px-6"><div className="skeleton h-8 w-72 rounded-lg" /><div className="skeleton mt-6 h-48 rounded-2xl" /></div>}>
        {params.then(({ id }) => <Content id={decodeURIComponent(id)} />)}
      </Suspense>
    </SiteShell>
  );
}
