/**
 * Live data adapter: turns the Python app's feed (real fixtures + model predictions)
 * into the site's `MatchFixture` shape. Runs on the server and in the browser.
 */
import type { PublicFeed, RawFootballFixture, RawFootballPrediction, RawNbaGame, RawNbaPrediction, RawPrediction } from "./feed-types";
import type { Confidence, MarketGroup, MatchFixture, Side, StandingRow, Status } from "./types";
import { dayStart } from "./mock";
import { basketballCommentary } from "./commentary";
import { myPrediction } from "./mypick";

/** Our league keys (Python) -> competition ids used across the site. */
export const LEAGUE_TO_COMP: Record<string, string> = {
  premier_league: "epl", la_liga: "laliga", serie_a: "seriea", bundesliga: "bundesliga", ligue_1: "ligue1", eredivisie: "eredivisie",
};
export const LIVE_FOOTBALL_COMPS = ["epl", "laliga", "seriea", "bundesliga", "ligue1", "eredivisie"];

const PALETTE = ["#C8102E", "#6CABDD", "#034694", "#132257", "#EF0107", "#FDB913", "#7A263A", "#003090", "#00A650", "#D71920", "#1B458F", "#E03A3E", "#95BFE5", "#241F20", "#FBEE23", "#DA291C", "#0057B8", "#B5121B"];
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export const teamColor = (name: string) => PALETTE[hash(name) % PALETTE.length];
export function teamShort(name: string) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter((w) => w && !/^(FC|AFC|CF|SC|AC|SV|VfB|VfL|RC|SSC|AS|US|OGC|FK|de|del|la)$/i.test(w));
  if (!words.length) return name.slice(0, 3).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return (words[0][0] + words[1].slice(0, 2)).toUpperCase();
}
const pct = (p: number) => Math.round(p * 100);
const ordinalWord = (n: number) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

/* ------------------------------ football maths ------------------------------ */

function poisson(k: number, l: number) { let f = 1; for (let i = 2; i <= k; i++) f *= i; return (Math.exp(-l) * l ** k) / f; }
function grid(lh: number, la: number, n = 8) { const g: number[][] = []; for (let h = 0; h <= n; h++) { g[h] = []; for (let a = 0; a <= n; a++) g[h][a] = poisson(h, lh) * poisson(a, la); } return g; }
function bisect(f: (x: number) => number, lo: number, hi: number) { for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; } return (lo + hi) / 2; }

/**
 * Expected goals for each side, consistent with the model's probabilities: total goals set
 * so that P(over 2.5) matches the model, split between the teams so the home-minus-away
 * win chance matches too (independent Poisson per team).
 */
function goalRates(p: RawFootballPrediction): [number, number] {
  const over = p.pOver ?? 0.5;
  const total = bisect((l) => 1 - (poisson(0, l) + poisson(1, l) + poisson(2, l)) - over, 0.3, 7);
  const target = p.pHome - p.pAway;
  const share = bisect((s) => {
    const g = grid(total * s, total * (1 - s));
    let hw = 0, aw = 0;
    g.forEach((row, h) => row.forEach((v, a) => { if (h > a) hw += v; else if (a > h) aw += v; }));
    return hw - aw - target;
  }, 0.05, 0.95);
  return [total * share, total * (1 - share)];
}

/** The most likely scoreline with the predicted outcome. */
export function likelyScore(p: RawFootballPrediction): [number, number] {
  const [lh, la] = goalRates(p);
  const g = grid(lh, la, 6);
  const outcome = p.pHome >= p.pDraw && p.pHome >= p.pAway ? "H" : p.pAway >= p.pDraw ? "A" : "D";
  let best: [number, number] = [1, 1], bv = -1;
  g.forEach((row, h) => row.forEach((v, a) => {
    const o = h > a ? "H" : a > h ? "A" : "D";
    if (o === outcome && v > bv) { bv = v; best = [h, a]; }
  }));
  return best;
}

/** Share of goals scored before half-time: 44.0% across 37,309 matches in data/football (43.5-44.6% by league). */
const FIRST_HALF_SHARE = 0.44;

/**
 * Markets the models are not trained on, estimated from the same expected goals
 * (Poisson; halves get a fixed share of the goals). Checked offline on 37,306 past
 * matches: every estimate was within about 2 points of the real frequency (README).
 */
/** Goal-based chances (0-1) from the same expected goals: over 1.5 / 3.5, both teams score, halves. */
export function goalEstimates(p: RawFootballPrediction) {
  const [lh, la] = goalRates(p);
  const l = lh + la;
  const atLeast = (k: number) => 1 - Array.from({ length: k }, (_, i) => poisson(i, l)).reduce((a, b) => a + b, 0);
  const halfWin = (share: number) => {
    let hw = 0, aw = 0;
    grid(lh * share, la * share).forEach((row, h) => row.forEach((v, a) => { if (h > a) hw += v; else if (a > h) aw += v; }));
    return [hw, aw];
  };
  const [h1, a1] = halfWin(FIRST_HALF_SHARE), [h2, a2] = halfWin(1 - FIRST_HALF_SHARE);
  return {
    o15: atLeast(2), o35: atLeast(4), btts: (1 - Math.exp(-lh)) * (1 - Math.exp(-la)),
    homeEitherHalf: 1 - (1 - h1) * (1 - h2), awayEitherHalf: 1 - (1 - a1) * (1 - a2), goalFirstHalf: 1 - Math.exp(-l * FIRST_HALF_SHARE),
  };
}

function estimatedMarkets(p: RawFootballPrediction, home: string, away: string): MarketGroup[] {
  const g = goalEstimates(p);
  const o15 = pct(g.o15), o35 = pct(g.o35), btts = pct(g.btts);
  return [
    { title: "Over / under 1.5 goals", estimated: true, rows: [{ label: "Over 1.5 goals", pct: o15 }, { label: "Under 1.5 goals", pct: 100 - o15 }] },
    { title: "Over / under 3.5 goals", estimated: true, rows: [{ label: "Over 3.5 goals", pct: o35 }, { label: "Under 3.5 goals", pct: 100 - o35 }] },
    { title: "Both teams to score", estimated: true, rows: [{ label: "Yes", pct: btts }, { label: "No", pct: 100 - btts }] },
    { title: "Halves", estimated: true, rows: [
      { label: `${home} win either half`, pct: pct(g.homeEitherHalf) },
      { label: `${away} win either half`, pct: pct(g.awayEitherHalf) },
      { label: "A goal before half-time", pct: pct(g.goalFirstHalf) },
    ] },
  ];
}

const footballConfidence = (p: number): Confidence => (p >= 0.6 ? "High" : p >= 0.45 ? "Medium" : "Low");
const nbaConfidence = (p: number): Confidence => (p >= 0.7 ? "High" : p >= 0.58 ? "Medium" : "Low");

/** What the write-up needs to know about a fixture beyond the prediction itself. */
interface WriteupContext { id: string; home: Side; away: Side; league?: string; tableSize?: number; h2h?: RawFootballFixture["h2h"]; recent?: RawFootballFixture["recent"] }

/* ------------------------------ statuses ------------------------------ */

function footballStatus(f: RawFootballFixture, now: Date): { status: Status; minute?: string } {
  if (f.status === "FINISHED" || f.status === "AWARDED") return { status: "finished" };
  const off = { POSTPONED: "Postponed", SUSPENDED: "Suspended", CANCELLED: "Cancelled" }[f.status];
  if (off) return { status: "postponed", minute: off }; // never "finished": it was not played
  if (f.status === "IN_PLAY" || f.status === "PAUSED") return { status: "live", minute: f.status === "PAUSED" ? "HT" : undefined };
  const ko = Date.parse(f.kickoff);
  if (now.getTime() >= ko && now.getTime() < ko + 2 * 3600e3) return { status: "live" };
  if (now.getTime() >= ko) return { status: "finished" }; // played; score arrives with the next data refresh
  return { status: "upcoming" };
}

function nbaStatus(g: RawNbaGame, now: Date): { status: Status } {
  if (g.status === "final") return { status: "finished" };
  const t = Date.parse(g.tipoff);
  if (now.getTime() >= t && now.getTime() < t + 2.5 * 3600e3) return { status: "live" };
  if (now.getTime() >= t) return { status: "finished" };
  return { status: "upcoming" };
}

/* ------------------------------ placeholders (locked cards) ------------------------------ */

const HIDDEN = { score: [0, 0] as [number, number], tag: "Prediction", confidence: "Medium" as Confidence, confidencePct: 50, analysis: "" };

/* ------------------------------ football ------------------------------ */

function footballPrediction(p: RawFootballPrediction, ctx: WriteupContext) {
  const home = ctx.home.name, away = ctx.away.name;
  const max = Math.max(p.pHome, p.pDraw, p.pAway);
  const outcome = max === p.pHome ? "H" : max === p.pAway ? "A" : "D";
  const tag = outcome === "H" ? "Home Win" : outcome === "A" ? "Away Win" : "Draw";
  const markets: MarketGroup[] = [
    { title: "Match result", rows: [{ label: `${home} win`, pct: pct(p.pHome) }, { label: "Draw", pct: pct(p.pDraw) }, { label: `${away} win`, pct: pct(p.pAway) }] },
    { title: "Double chance", rows: [{ label: `${home} or draw`, pct: pct(p.pHome + p.pDraw) }, { label: `${home} or ${away}`, pct: pct(p.pHome + p.pAway) }, { label: `${away} or draw`, pct: pct(p.pAway + p.pDraw) }] },
  ];
  if (p.pOver != null) markets.splice(1, 0, { title: "Over / under 2.5 goals", rows: [{ label: "Over 2.5 goals", pct: pct(p.pOver) }, { label: "Under 2.5 goals", pct: 100 - pct(p.pOver) }] });
  if (p.pOver != null) markets.push(...estimatedMarkets(p, home, away));
  const score = likelyScore(p);
  const g = p.pOver != null ? goalEstimates(p) : null;
  const mine = myPrediction({
    id: ctx.id, home: { name: home, position: ctx.home.position }, away: { name: away, position: ctx.away.position },
    h2h: ctx.h2h ?? [], recent: ctx.recent, pHome: p.pHome, pDraw: p.pDraw, pAway: p.pAway,
    goals: g && p.pOver != null ? { o25: p.pOver, o15: g.o15, btts: g.btts } : undefined,
    likely: score,
  });
  const analysis = mine.text;
  return {
    outcome,
    prediction: {
      score, tag, confidence: footballConfidence(max), confidencePct: pct(max),
      analysis,
      probs: [{ label: `${home} win`, pct: pct(p.pHome) }, { label: "Draw", pct: pct(p.pDraw) }, { label: `${away} win`, pct: pct(p.pAway) }],
      myPick: { reasons: mine.reasons, picks: mine.picks },
      model: p.model,
    },
    markets,
  };
}

function footballStandings(feed: PublicFeed, f: RawFootballFixture): StandingRow[] | undefined {
  const table = feed.football.leagues[f.league]?.table;
  if (!table?.length) return undefined;
  const idx = [table.findIndex((r) => r.key === f.homeKey), table.findIndex((r) => r.key === f.awayKey)].filter((i) => i >= 0);
  const keep = new Set<number>();
  for (let i = 0; i < Math.min(4, table.length); i++) keep.add(i);
  idx.forEach((i) => { keep.add(i); if (i > 0) keep.add(i - 1); if (i < table.length - 1) keep.add(i + 1); });
  const n = table.length;
  return [...keep].sort((a, b) => a - b).map((i) => {
    const r = table[i];
    return {
      pos: r.pos, team: r.team, short: teamShort(r.team), color: teamColor(r.key), logo: feed.logos?.football[r.key], p: r.p, w: r.w, d: r.d, l: r.l, gf: r.gf, ga: r.ga, pts: r.pts,
      tag: r.pos <= 4 ? "UCL" : r.pos === 5 ? "UEL" : r.pos > n - 3 ? "REL" : undefined,
      highlight: r.key === f.homeKey || r.key === f.awayKey,
    } satisfies StandingRow;
  });
}

export function footballFixture(feed: PublicFeed, f: RawFootballFixture, now: Date): MatchFixture {
  const table = feed.football.leagues[f.league]?.table ?? [];
  const pos = (key: string) => table.find((r) => r.key === key)?.pos;
  const side = (name: string, key: string, form: RawFootballFixture["form"]["home"]): Side => ({ id: key, name, short: teamShort(name), color: teamColor(key), logo: feed.logos?.football[key], position: pos(key), form });
  const home = side(f.home, f.homeKey, f.form.home), away = side(f.away, f.awayKey, f.form.away);
  const st = footballStatus(f, now);
  const leagueName = feed.football.leagues[f.league]?.name;
  const built = f.prediction ? footballPrediction(f.prediction, { id: f.id, home, away, league: leagueName, tableSize: table.length || undefined, h2h: f.h2h, recent: f.recent }) : null;
  const result = st.status === "finished" && f.score ? f.score : undefined;
  const actual = result ? (result[0] > result[1] ? "H" : result[0] < result[1] ? "A" : "D") : null;
  return {
    kind: "match", id: f.id, sport: "football", competitionId: LEAGUE_TO_COMP[f.league] ?? f.league,
    round: `Season ${f.season}`, kickoff: f.kickoff, status: st.status, minute: st.minute,
    home, away, result, correct: built && actual ? built.outcome === actual : undefined,
    prediction: built?.prediction ?? { ...HIDDEN, tag: f.gated ? "Prediction" : "No prediction" },
    markets: built?.markets ?? [],
    standings: footballStandings(feed, f),
    info: { h2h: f.h2h, recent: f.recent, last5: f.last5, competition: leagueName, model: f.prediction?.model, tableSize: table.length || undefined },
    source: "live", gated: !!f.gated, noPrediction: !f.prediction && !f.gated,
  };
}

/** Official NBA three-letter team codes. */
export const NBA_CODES: Record<string, string> = {
  "Atlanta Hawks": "ATL", "Boston Celtics": "BOS", "Brooklyn Nets": "BKN", "Charlotte Hornets": "CHA", "Chicago Bulls": "CHI",
  "Cleveland Cavaliers": "CLE", "Dallas Mavericks": "DAL", "Denver Nuggets": "DEN", "Detroit Pistons": "DET", "Golden State Warriors": "GSW",
  "Houston Rockets": "HOU", "Indiana Pacers": "IND", "Los Angeles Clippers": "LAC", "LA Clippers": "LAC", "Los Angeles Lakers": "LAL",
  "Memphis Grizzlies": "MEM", "Miami Heat": "MIA", "Milwaukee Bucks": "MIL", "Minnesota Timberwolves": "MIN", "New Orleans Pelicans": "NOP",
  "New York Knicks": "NYK", "Oklahoma City Thunder": "OKC", "Orlando Magic": "ORL", "Philadelphia 76ers": "PHI", "Phoenix Suns": "PHX",
  "Portland Trail Blazers": "POR", "Sacramento Kings": "SAC", "San Antonio Spurs": "SAS", "Toronto Raptors": "TOR", "Utah Jazz": "UTA",
  "Washington Wizards": "WAS",
};
const nbaShort = (name: string) => NBA_CODES[name] ?? teamShort(name);

/* ------------------------------ NBA ------------------------------ */

function nbaPrediction(p: RawNbaPrediction, ctx: WriteupContext) {
  const home = ctx.home.name, away = ctx.away.name, hs = ctx.home.short, as = ctx.away.short;
  const pf = Math.max(p.pHome, 1 - p.pHome);
  const analysis = basketballCommentary({
    id: ctx.id, pHome: p.pHome, factors: p.factors, leagueSize: ctx.tableSize,
    home: { name: home, record: ctx.home.record, rank: ctx.home.position, form: ctx.home.form },
    away: { name: away, record: ctx.away.record, rank: ctx.away.position, form: ctx.away.form },
  });
  return {
    prediction: {
      score: [pct(p.pHome), 100 - pct(p.pHome)] as [number, number],
      headline: `${p.pHome >= 0.5 ? hs : as} ${pct(pf)}%`,
      tag: p.pHome >= 0.5 ? "Home Win" : "Away Win", confidence: nbaConfidence(pf), confidencePct: pct(pf),
      analysis,
      probs: [{ label: `${home} win`, pct: pct(p.pHome) }, { label: `${away} win`, pct: 100 - pct(p.pHome) }],
      // The write-up already explains the case from records, form, rest and home court.
      myPick: { reasons: [analysis], picks: [{ kind: "win", label: `${p.pHome >= 0.5 ? home : away} to win`, pct: pct(pf) }] },
      model: "Logistic regression",
    },
    markets: [{ title: "Match winner", rows: [{ label: `${home} (home)`, pct: pct(p.pHome) }, { label: `${away} (away)`, pct: 100 - pct(p.pHome) }] }] as MarketGroup[],
  };
}

function nbaStandings(feed: PublicFeed, g: RawNbaGame): StandingRow[] | undefined {
  const s = feed.nba.standings;
  if (!s.length) return undefined;
  const idx = [s.findIndex((r) => r.team === g.home), s.findIndex((r) => r.team === g.away)].filter((i) => i >= 0);
  const keep = new Set<number>([0, 1, 2]);
  idx.forEach((i) => { keep.add(i); if (i > 0) keep.add(i - 1); if (i < s.length - 1) keep.add(i + 1); });
  return [...keep].sort((a, b) => a - b).map((i) => {
    const r = s[i];
    return { pos: r.pos, team: r.team, short: nbaShort(r.team), color: teamColor(r.team), logo: feed.logos?.nba[r.team], p: r.w + r.l, w: r.w, d: 0, l: r.l, gf: NaN, ga: NaN, pts: Math.round(r.pct * 1000), highlight: r.team === g.home || r.team === g.away };
  });
}

export function nbaFixture(feed: PublicFeed, g: RawNbaGame, now: Date): MatchFixture {
  const side = (name: string, which: "home" | "away"): Side => ({ id: name, name, short: nbaShort(name), color: teamColor(name), logo: feed.logos?.nba[name], position: g.rank[which] ?? undefined, record: g.record[which] ?? undefined, form: g.form[which] });
  const home = side(g.home, "home"), away = side(g.away, "away");
  const st = nbaStatus(g, now);
  const built = g.prediction ? nbaPrediction(g.prediction, { id: g.id, home, away, tableSize: feed.nba.standings.length || undefined }) : null;
  const result = st.status === "finished" && g.score ? g.score : undefined;
  return {
    kind: "match", id: g.id, sport: "basketball", competitionId: "nba", round: "Regular season", kickoff: g.tipoff, status: st.status,
    home, away, result, correct: built && result ? (g.prediction!.pHome >= 0.5) === (result[0] > result[1]) : undefined,
    prediction: built?.prediction ?? { ...HIDDEN, headline: "—", tag: g.gated ? "Prediction" : "No prediction" },
    markets: built?.markets ?? [],
    standings: nbaStandings(feed, g),
    info: { h2h: [], last5: g.last5, competition: "NBA", model: built ? "Logistic regression" : undefined, tableSize: feed.nba.standings.length || undefined },
    source: "live", gated: !!g.gated, noPrediction: !g.prediction && !g.gated,
  };
}

/* ------------------------------ queries ------------------------------ */

export function liveFixtures(feed: PublicFeed, sport: "football" | "basketball", dayOffset: number, now: Date): MatchFixture[] {
  const start = dayStart(dayOffset, now).getTime(), end = start + 864e5;
  const inDay = (iso: string) => { const t = Date.parse(iso); return t >= start && t < end; };
  const list = sport === "football"
    ? feed.football.fixtures.filter((f) => inDay(f.kickoff)).map((f) => footballFixture(feed, f, now))
    : feed.nba.games.filter((g) => inDay(g.tipoff)).map((g) => nbaFixture(feed, g, now));
  return list.sort((a, b) => a.kickoff.localeCompare(b.kickoff));
}

export function liveFixtureById(feed: PublicFeed, id: string, now: Date): MatchFixture | null {
  if (id.startsWith("fb-")) { const f = feed.football.fixtures.find((x) => x.id === id); return f ? footballFixture(feed, f, now) : null; }
  const g = feed.nba.games.find((x) => x.id === id);
  return g ? nbaFixture(feed, g, now) : null;
}

/** Fill a locked card in once the server has sent its prediction. */
export function withPrediction(f: MatchFixture, raw: RawPrediction): MatchFixture {
  if (raw.sport === "football" && f.sport === "football") {
    const b = footballPrediction(raw.p, { id: f.id, home: f.home, away: f.away, league: f.info.competition, tableSize: f.info.tableSize, h2h: f.info.h2h, recent: f.info.recent });
    const actual = f.result ? (f.result[0] > f.result[1] ? "H" : f.result[0] < f.result[1] ? "A" : "D") : null;
    return { ...f, prediction: b.prediction, markets: b.markets, gated: false, correct: actual ? b.outcome === actual : f.correct, info: { ...f.info, model: raw.p.model } };
  }
  if (raw.sport === "basketball" && f.sport === "basketball") {
    const b = nbaPrediction(raw.p, { id: f.id, home: f.home, away: f.away, tableSize: f.info.tableSize });
    return { ...f, prediction: b.prediction, markets: b.markets, gated: false, info: { ...f.info, model: "Logistic regression" } };
  }
  return f;
}

export const describeWhen = (iso: string) => new Date(iso).toLocaleString([], { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
export const positionLabel = (f: MatchFixture, s: Side) => (f.sport === "basketball" ? s.record ?? "" : s.position ? ordinalWord(s.position) : "");
