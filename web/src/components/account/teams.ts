import type { PublicFeed } from "@/data/feed-types";
import type { Favourite } from "@/lib/account";
import { NBA_CODES, teamColor, teamShort } from "@/data/live";

/** Every team the site covers, grouped by league, for the favourite-team picker. */
export interface TeamOption { key: string; label: string; alt: string; logo?: string; short: string; color: string; sport: Favourite["sport"]; league: string }
export interface TeamGroup { id: string; name: string; logo?: string; sport: Favourite["sport"]; teams: TeamOption[] }

const ORDER = ["premier_league", "la_liga", "serie_a", "bundesliga", "ligue_1", "eredivisie"];
const byLabel = (a: TeamOption, b: TeamOption) => a.label.localeCompare(b.label);

export function teamGroups(feed: PublicFeed | null): TeamGroup[] {
  if (!feed) return [];
  const leagues = Object.entries(feed.football.leagues)
    .sort(([a], [b]) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99))
    .map(([id, l]): TeamGroup => ({
      id, name: l.name, logo: feed.logos?.leagues[id], sport: "football",
      teams: l.table.map((r): TeamOption => ({ key: r.key, label: r.team, alt: r.key, logo: feed.logos?.football[r.key], short: teamShort(r.team), color: teamColor(r.key), sport: "football", league: l.name })).sort(byLabel),
    }));
  const nba: TeamGroup = {
    id: "nba", name: "NBA", logo: feed.logos?.leagues.nba, sport: "basketball",
    teams: feed.nba.standings.map((r): TeamOption => ({ key: r.team, label: r.team, alt: NBA_CODES[r.team] ?? "", logo: feed.logos?.nba[r.team], short: NBA_CODES[r.team] ?? teamShort(r.team), color: teamColor(r.team), sport: "basketball", league: "NBA" })).sort(byLabel),
  };
  return nba.teams.length ? [...leagues, nba] : leagues;
}

export function findTeam(groups: TeamGroup[], fav: Favourite | null): TeamOption | null {
  if (!fav) return null;
  for (const g of groups) for (const t of g.teams) if (t.sport === fav.sport && t.key === fav.key) return t;
  return null;
}
