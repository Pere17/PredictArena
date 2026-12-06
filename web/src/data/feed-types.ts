/** Shape of web/data/feed.json, written by scripts/export_web_feed.py in the Python app. */

export interface RawFactor { factor: string; push: number; detail: string }

export interface RawFootballPrediction {
  model: string; pHome: number; pDraw: number; pAway: number; pOver: number | null;
  factors: RawFactor[]; ouFactors: RawFactor[]; predictedAt: string;
}
export interface RawNbaPrediction { pHome: number; factors: RawFactor[] }

/** One of a side's last games: date, opponent, venue (H/A), goals or points for and against. */
export interface RawLastGame { date: string; opp: string; venue: "H" | "A"; gf: number; ga: number }

export interface RawH2H { date: string; home: string; away: string; score: string; winner: "home" | "away" | "draw" }

export interface RawFootballFixture {
  id: string; league: string; season: string; kickoff: string; status: string;
  home: string; away: string; homeKey: string; awayKey: string;
  score: [number, number] | null;
  form: { home: ("W" | "D" | "L")[]; away: ("W" | "D" | "L")[] };
  h2h: RawH2H[];
  /** Each side's last league games, newest first: venue + goals for-against ("H2-1"). */
  recent?: { home: string[]; away: string[] };
  /** Each side's last 5 league games, newest first (older feeds: absent). */
  last5?: { home: RawLastGame[]; away: RawLastGame[] };
  prediction: RawFootballPrediction | null;
  /** Public feed only: a prediction exists but is withheld until the visitor may see it. */
  gated?: boolean;
}

export interface RawTableRow { pos: number; team: string; key: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }

export interface RawNbaGame {
  id: string; tipoff: string; status: "scheduled" | "final";
  home: string; away: string; score: [number, number] | null;
  record: { home: string | null; away: string | null };
  rank: { home: number | null; away: number | null };
  form: { home: ("W" | "L")[]; away: ("W" | "L")[] };
  last5?: { home: RawLastGame[]; away: RawLastGame[] };
  prediction: RawNbaPrediction | null;
  gated?: boolean;
}

/** A headline from a publisher's RSS feed. `teams` holds football team keys or NBA team names.
 *  `image` is the publisher's own thumbnail URL (BBC, Guardian or CBS image servers only). */
export interface RawNewsItem {
  id: string; sport: "football" | "basketball" | "tennis" | "golf";
  source: string; title: string; summary: string; url: string; published: string; teams: string[];
  /** The subset of `teams` named in the headline itself (older feeds: absent). */
  headlineTeams?: string[];
  image?: string | null;
}

export interface RawFeed {
  generatedAt: string;
  football: { leagues: Record<string, { name: string; table: RawTableRow[] }>; fixtures: RawFootballFixture[] };
  nba: { standings: { pos: number; team: string; w: number; l: number; pct: number }[]; games: RawNbaGame[] };
  accuracy: { sport: "football" | "basketball" | "tennis" | "golf"; label: string; pct: number; n: number; window: string }[];
  /** Local image paths (/logos/...): football and NBA by team key, leagues by league key. */
  logos?: { football: Record<string, string>; nba: Record<string, string>; leagues: Record<string, string> };
  recent: { sport: "football" | "basketball"; match: string; pick: string; hit: boolean; date: string }[];
  news?: RawNewsItem[];
}

/** What the browser receives: upcoming predictions removed, plus the featured and tip ids. */
export interface PublicFeed extends RawFeed {
  featuredId: string | null;
  tipId: string | null;
}

export type RawPrediction = { sport: "football"; p: RawFootballPrediction } | { sport: "basketball"; p: RawNbaPrediction };
