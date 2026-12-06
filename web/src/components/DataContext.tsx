"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { PublicFeed } from "@/data/feed-types";
import type { Competition, Fixture, MatchFixture, SportId } from "@/data/types";
import { COMPETITIONS, RECENT_RESULTS, competitionsFor, getFixtures, getHeroFixture, getTipOfTheDay } from "@/data/mock";
import { LEAGUE_TO_COMP, LIVE_FOOTBALL_COMPS, liveFixtureById, liveFixtures } from "@/data/live";

/**
 * One place that decides where each sport's data comes from:
 * football and basketball from the Python models' live feed (when it exists),
 * tennis and golf from illustrative sample data.
 */
export interface DataApi {
  feed: PublicFeed | null;
  isLive: (sport: SportId) => boolean;
  competitions: (sport: SportId) => Competition[];
  fixtures: (sport: SportId, day: number, now: Date) => Fixture[];
  hero: (now: Date) => MatchFixture;
  tip: (now: Date) => Fixture | null;
  recent: { sport: SportId; match: string; pick: string; hit: boolean; date?: string }[];
  updatedAt: string | null;
}

const Ctx = createContext<DataApi | null>(null);

export function DataProvider({ feed, children }: { feed: PublicFeed | null; children: ReactNode }) {
  const api = useMemo<DataApi>(() => {
    const live = (sport: SportId) => !!feed && (sport === "football" ? feed.football.fixtures.length > 0 : sport === "basketball" ? feed.nba.games.length > 0 : false);
    return {
      feed,
      isLive: live,
      competitions: (sport) => {
        if (!live(sport)) return competitionsFor(sport);
        const ids = sport === "football" ? LIVE_FOOTBALL_COMPS : ["nba"];
        const logoFor = (id: string) => { const key = Object.keys(LEAGUE_TO_COMP).find((k) => LEAGUE_TO_COMP[k] === id); return key ? feed?.logos?.leagues[key] : undefined; };
        return ids.map((id) => COMPETITIONS.find((c) => c.id === id)!).filter(Boolean).map((c) => ({ ...c, logo: logoFor(c.id) }));
      },
      fixtures: (sport, day, now) => (live(sport) ? liveFixtures(feed!, sport as "football" | "basketball", day, now) : getFixtures(sport, day, now)),
      hero: (now) => (feed?.featuredId && liveFixtureById(feed, feed.featuredId, now)) || getHeroFixture(now),
      tip: (now) => (feed ? (feed.tipId ? liveFixtureById(feed, feed.tipId, now) : null) : getTipOfTheDay(now)),
      recent: feed?.recent?.length ? feed.recent : RECENT_RESULTS,
      updatedAt: feed?.generatedAt ?? null,
    };
  }, [feed]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useData(): DataApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useData must be used inside DataProvider");
  return v;
}
