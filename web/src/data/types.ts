/**
 * PredictArena data model.
 * Football and NBA come from the Python app's live feed (src/data/live.ts);
 * tennis and golf use the illustrative sample data in src/data/mock.ts.
 */

export type SportId = "football" | "basketball" | "tennis" | "golf";
/** postponed: postponed, suspended or cancelled; `minute` then holds the word to show. */
export type Status = "upcoming" | "live" | "finished" | "postponed";
export type Confidence = "Low" | "Medium" | "High";
export type FormResult = "W" | "D" | "L";

export interface Sport {
  id: SportId;
  name: string;
  tagline: string;
  description: string;
  competitions: string[];
}

export interface Competition {
  id: string;
  sport: SportId;
  name: string;
  short: string; // 2-4 letter monogram used as the logo placeholder
  country: string; // flag code, see components/ui/Flag.tsx
  color: string;
  /** Emblem image (live data only). */
  logo?: string;
  /** Round / matchday label for a given day offset. */
  round: (dayOffset: number) => string;
}

export interface Side {
  id: string;
  name: string;
  short: string;
  color: string;
  flag?: string; // individual sports
  logo?: string; // club crest / team logo (live data)
  position?: number; // league position or ranking
  record?: string; // e.g. "14-6" (basketball)
  form: FormResult[]; // last 5, oldest first
}

export interface MarketRow { label: string; pct: number; }
/** `estimated`: worked out from the model's goal predictions, not a trained model of its own. */
export interface MarketGroup { title: string; rows: MarketRow[]; estimated?: boolean }

export interface StandingRow {
  pos: number; team: string; short: string; color: string;
  p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number;
  tag?: "UCL" | "UEL" | "UECL" | "REL" | "PO";
  logo?: string;
  highlight?: boolean;
}

export interface LineupPlayer { name: string; num: number; pos: string; x: number; y: number; }
export interface Absence { name: string; kind: "injury" | "suspension" | "doubtful"; note: string; }
export interface Lineup { coach: string; formation: string; players: LineupPlayer[]; absences: Absence[]; }

export interface H2HMeeting { date: string; home: string; away: string; score: string; winner: "home" | "away" | "draw"; }

export interface KeyPlayer { name: string; team: string; pts: number; reb: number; ast: number; }
export interface ServeStats { label: string; home: number; away: number; unit?: string; }

export interface Prediction {
  score: [number, number];
  tag: string; // Home Win / Draw / Away Win / BTTS / Over 2.5 / player-specific
  confidence: Confidence;
  confidencePct: number; // 0-100
  analysis: string;
  /** Shown instead of the score where the model predicts no score (NBA: "BOS 62%"). */
  headline?: string;
  /** Outcome probabilities from the model, 0-100. */
  probs?: MarketRow[];
  /** Why: each factor's push towards the pick (from the model). */
  factors?: { factor: string; push: number; detail: string }[];
  extraFactors?: { title: string; items: { factor: string; push: number; detail: string }[] };
  model?: string;
  /** "My prediction": the facts behind the call, and the call itself (football and NBA live data). */
  myPick?: { reasons: string[]; picks: { kind: string; label: string; pct: number; estimate?: boolean }[] };
}

export interface MatchFixture {
  kind: "match";
  id: string;
  sport: Exclude<SportId, "golf">;
  competitionId: string;
  round: string;
  kickoff: string; // ISO, UTC
  status: Status;
  minute?: string; // live clock label
  home: Side;
  away: Side;
  liveScore?: [number, number];
  result?: [number, number];
  correct?: boolean;
  prediction: Prediction;
  markets: MarketGroup[];
  standings?: StandingRow[];
  lineups?: { home: Lineup; away: Lineup };
  info: { venue?: string; city?: string; referee?: string; surface?: string; h2h: H2HMeeting[]; /** Each side's last league games, newest first ("H2-1"). */ recent?: { home: string[]; away: string[] }; /** Each side's last 5 games, newest first. */ last5?: { home: LastGame[]; away: LastGame[] }; competition?: string; model?: string; /** Teams in the league table (for the write-up). */ tableSize?: number };
  /** "live" = real fixture and model prediction; otherwise illustrative sample data. */
  source?: "live" | "sample";
  /** The prediction is withheld until the server confirms the visitor may see it. */
  gated?: boolean;
  /** No prediction was stored for this fixture. */
  noPrediction?: boolean;
  basketball?: {
    spread: string; spreadPct: number; total: number; overPct: number;
    quarters: [number, number][]; keyPlayers: KeyPlayer[]; injuries: Absence[];
  };
  tennis?: { surface: string; bestOf: 3 | 5; stats: ServeStats[]; h2hRecord: [number, number] };
}

export interface GolfPlayer { name: string; flag: string; score: number; thru: string; winPct: number; sg: { ott: number; app: number; arg: number; putt: number }; }

export interface GolfEvent {
  kind: "tournament";
  id: string;
  sport: "golf";
  competitionId: string;
  name: string;
  round: string;
  kickoff: string;
  status: Status;
  course: string;
  location: string;
  par: number;
  yardage: number;
  leaderboard: GolfPlayer[];
  prediction: Prediction;
  sgHighlights: string[];
  correct?: boolean;
}

export type Fixture = MatchFixture | GolfEvent;

export interface LastGame { date: string; opp: string; venue: "H" | "A"; gf: number; ga: number }
