/**
 * Match write-ups in plain, conversational English, built from the prediction's own data.
 *
 * Rules:
 *  - Every claim comes from a number the site already holds: win chances, the factors the
 *    model reports (strength rating, goal difference, rest, past meetings, points margin),
 *    last-five form, table positions and records. If a fact is missing, the sentence that
 *    would use it is skipped. Nothing is invented.
 *  - The model's maths is never changed here; this only puts it into words.
 *  - Wording, order, opening and length vary by fixture (seeded by its id), so cards next to
 *    each other don't read alike, while one fixture always reads the same on every visit.
 *  - No jargon ("Elo", "metrics", "the model suggests"): say what the numbers mean.
 *
 * Templates may contain ⟨more⟩ or ⟨more|first⟩: "more" is used when the sentence follows
 * another reason ("…, too"), "first" (or nothing) when it is the first reason given.
 *
 * Self-contained (type-only imports) so it runs on the server, in the browser and in tests.
 */
import type { RawFactor } from "./feed-types";
import type { FormResult } from "./types";

/* ============================== voice & helpers ============================== */

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Seeded choices for one write-up. */
class Voice {
  private s: number;
  constructor(id: string) { this.s = hash(id) || 1; }
  r() { this.s = (this.s + 0x6d2b79f5) | 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.r() * a.length)]; }
  chance(p: number) { return this.r() < p; }
  shuffle<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const NUM = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const num = (n: number) => NUM[n] ?? String(n);
const plural = (n: number, word: string, many = `${word}s`) => `${num(n)} ${n === 1 ? word : many}`;
const ORD_WORD = ["", "first", "second", "third", "fourth", "fifth", "sixth"];
const ordinal = (n: number) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const place = (n: number) => ORD_WORD[n] ?? ordinal(n);
const possessive = (name: string) => (name.endsWith("s") ? `${name}'` : `${name}'s`);
/** Resolve ⟨more|first⟩ markers for a sentence that is (or isn't) the first reason. */
const flow = (s: string, first: boolean) => s.replace(/⟨([^|⟩]*)(?:\|([^⟩]*))?⟩/g, (_, more: string, alt?: string) => (first ? alt ?? "" : more));
/** Tidy sentences into a paragraph. */
const para = (parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).map((s) => cap((s as string).trim())).join(" ").replace(/\s+([,.:;])/g, "$1").replace(/\.\./g, ".");

const HALVES: Record<number, string> = { 0.5: "half a goal", 1: "one", 1.5: "one and a half", 2: "two", 2.5: "two and a half", 3: "three", 3.5: "three and a half", 4: "four" };
/** "just over two goals" (or "just over two" when `noun` is false). */
function perGame(x: number, noun = true) {
  const r = Math.max(0.5, Math.round(x * 2) / 2), d = x - r;
  const w = HALVES[r] ?? String(r);
  const lead = Math.abs(d) < 0.1 ? "around" : d > 0 ? "just over" : "just under";
  return `${lead} ${w}${noun && r !== 0.5 ? (r === 1 ? " goal" : " goals") : ""}`;
}
/** Size of an average goal margin, in words. */
function goalMargin(gd: number) {
  const a = Math.abs(gd);
  if (a >= 2.75) return `${num(Math.round(a))} goals`;
  if (a >= 1.75) return "two goals";
  if (a >= 1.3) return "a goal and a half";
  if (a >= 0.9) return "about a goal";
  if (a >= 0.6) return "the best part of a goal";
  return "a fraction of a goal";
}

/* ============================== form ============================== */

interface FormRead { text: string; quality: number; short: string }

/** What a last-five run says, as a past-participle phrase ("won four of their last five"). */
function readForm(form: FormResult[] | undefined, v: Voice, draws = true): FormRead | null {
  if (!form || form.length < 3) return null;
  const n = form.length, W = form.filter((x) => x === "W").length, D = form.filter((x) => x === "D").length, L = n - W - D;
  const rev = [...form].reverse(); // most recent first
  const streak = (k: FormResult) => { let c = 0; for (const x of rev) { if (x === k) c++; else break; } return c; };
  const sinceWin = rev.findIndex((x) => x === "W");
  const quality = (W * 3 + D) / (n * 3);
  let text: string, short: string;
  if (W === n) { text = v.pick([`won all ${num(n)} of their last ${num(n)}`, `won ${num(n)} on the bounce`]); short = `${num(n)} straight wins`; }
  else if (streak("W") >= 3) { text = v.pick([`won their last ${num(streak("W"))} in a row`, `strung together ${num(streak("W"))} straight wins`]); short = `${num(streak("W"))} wins on the spin`; }
  else if (L === 0 && n >= 4 && draws) { text = W ? v.pick([`gone ${num(n)} games without defeat`, `not lost in ${num(n)}`]) : `drawn each of their last ${num(n)}`; short = `unbeaten in ${num(n)}`; }
  else if (streak("L") >= 3) { text = v.pick([`lost their last ${num(streak("L"))}`, `been beaten in each of their last ${num(streak("L"))}`]); short = `${num(streak("L"))} straight defeats`; }
  else if (sinceWin === -1) { text = v.pick([`not won in ${num(n)}`, `gone ${num(n)} without a win`]); short = `winless in ${num(n)}`; }
  else if (sinceWin >= 4) { text = `not won in ${num(sinceWin)}`; short = `winless in ${num(sinceWin)}`; }
  else if (W >= 4) { text = v.pick([`won ${num(W)} of their last ${num(n)}`, `picked up ${num(W)} wins from ${num(n)}`]); short = `${num(W)} wins from ${num(n)}`; }
  else if (W === 3) { text = v.pick([`won three of their last ${num(n)}`, `taken three wins from their last ${num(n)}`]); short = `three wins in ${num(n)}`; }
  else if (W === 1) { text = v.pick([`won just once in their last ${num(n)}`, `managed only one win in ${num(n)}`]); short = `one win in ${num(n)}`; }
  else { text = v.pick([`been up and down, with ${plural(W, "win")} and ${plural(L, "defeat")} in their last ${num(n)}`, `had a mixed run: ${plural(W, "win")}${draws && D ? `, ${plural(D, "draw")}` : ""} and ${plural(L, "defeat")} in ${num(n)}`]); short = "mixed form"; }
  return { text, quality, short };
}

/* ============================== factor notes ============================== */

/** Numbers from the model's factor notes, with team names swapped for markers first. */
function notes(factors: RawFactor[] | undefined, homeName: string, awayName: string) {
  const map = new Map<string, { push: number; d: string }>();
  const [first, second] = homeName.length >= awayName.length ? [[homeName, "§H"], [awayName, "§A"]] : [[awayName, "§A"], [homeName, "§H"]];
  for (const f of factors ?? []) map.set(f.factor, { push: f.push, d: f.detail.split(first[0]).join(first[1]).split(second[0]).join(second[1]) });
  const pair = (name: string, re: RegExp): [number, number] | null => { const m = map.get(name)?.d.match(re); return m ? [parseFloat(m[1]), parseFloat(m[2])] : null; };
  const one = (name: string, re: RegExp): number | null => { const m = map.get(name)?.d.match(re); return m ? parseFloat(m[1]) : null; };
  const raw = (name: string) => map.get(name)?.d ?? "";
  return { pair, one, raw, push: (name: string) => map.get(name)?.push ?? 0 };
}

type Point = { key: string; weight: number; say: (first: boolean) => string };

/* ============================== football ============================== */

export interface TeamFacts { name: string; form?: FormResult[]; pos?: number; record?: string; rank?: number }

export interface FootballInput {
  id: string;
  league?: string;
  home: TeamFacts; away: TeamFacts;
  /** Names the model uses in its factor notes (feed keys), when different from the display names. */
  keys?: { home: string; away: string };
  tableSize?: number;
  pick: "H" | "D" | "A";
  pHome: number; pDraw: number; pAway: number;
  pOver?: number | null;
  likely?: [number, number];
  factors?: RawFactor[]; ouFactors?: RawFactor[];
}

/** Friendlier names for prose ("Forest", not "Nottingham"; "Brighton", not "Brighton Hove"). */
const PROSE: Record<string, string> = {
  "Nottingham": "Forest", "Brighton Hove": "Brighton", "Atleti": "Atlético", "Athletic": "Athletic Club", "HSV": "Hamburg",
  "Go Ahead": "Go Ahead Eagles", "NEC": "NEC Nijmegen", "Sittard": "Fortuna Sittard", "Olympique Lyon": "Lyon", "Stade Rennais": "Rennes",
  "Leeds United": "Leeds", "Ipswich Town": "Ipswich", "Coventry City": "Coventry", "Hull City": "Hull", "Bremen": "Werder Bremen", "Paris FC": "Paris FC",
  "1. FC Köln": "Köln", "Barça": "Barcelona", "M'gladbach": "Gladbach",
};
export const proseName = (n: string) => PROSE[n] ?? n.replace(/\s+(FC|SCO|1907)$/, "").replace(/^(RC|SC|AC|AS|SSC|US|FC)\s+/, "").trim();

/** "in the Premier League", "in La Liga", "in Serie A". */
const leagueIn = (league?: string) => (!league ? "" : /^(La |Serie |Ligue |LaLiga)/.test(league) ? `in ${league}` : `in the ${league}`);

/** Where a team sits, as a phrase that follows "are": "top of the table", "in the bottom three", "down in 15th". */
function tableSpot(pos: number, size: number, v: Voice) {
  if (pos === 1) return v.pick(["top of the table", "top of the league"]);
  if (pos <= 4) return v.pick([place(pos), "in the top four"]);
  if (size && pos > size - 3) return v.pick(["in the relegation zone", "in the bottom three", `down in ${ordinal(pos)}, in the drop zone`]);
  if (size && pos > size - 6) return v.pick([`down in ${ordinal(pos)}`, `${ordinal(pos)}, nearer the bottom than the top`]);
  return v.pick([ordinal(pos), `${ordinal(pos)}`, `sitting ${ordinal(pos)}`]);
}

export function footballCommentary(x: FootballInput): string {
  const v = new Voice(x.id + "|fb");
  const H = proseName(x.home.name), A = proseName(x.away.name);
  const draw = x.pick === "D";
  const homeFav = x.pick === "H" || (draw && x.pHome >= x.pAway);
  const F = homeFav ? H : A, Dg = homeFav ? A : H;
  const fT = homeFav ? x.home : x.away, dT = homeFav ? x.away : x.home;
  const pPick = x.pick === "H" ? x.pHome : x.pick === "A" ? x.pAway : x.pDraw;
  const band = draw ? 1 : pPick >= 0.68 ? 3 : pPick >= 0.53 ? 2 : pPick >= 0.45 ? 1 : 0;
  const k = x.keys ?? { home: x.home.name, away: x.away.name };
  const N = notes(x.factors, k.home, k.away), O = notes(x.ouFactors, k.home, k.away);
  const forFav = (p: [number, number] | null) => (p ? (homeFav ? { f: p[0], d: p[1] } : { f: p[1], d: p[0] }) : null);

  const elo = forFav(N.pair("Team strength (Elo)", /§H (\d+), §A (\d+)/));
  const venue = N.pair("Home / away form", /§H at home ([+-]?[\d.]+), §A away ([+-]?[\d.]+)/); // [home side at home, away side away]
  const recent = forFav(N.pair("Recent form", /§H ([+-]?[\d.]+), §A ([+-]?[\d.]+)/));
  const rest = forFav(N.pair("Rest days", /§H (\d+), §A (\d+)/));
  const h2hM = N.raw("Head-to-head").match(/Last (\d+) meetings?: §H won (\d+), (\d+) draws?, §A won (\d+)/);
  const h2h = h2hM ? { n: +h2hM[1], f: homeFav ? +h2hM[2] : +h2hM[4], d: +h2hM[3], o: homeFav ? +h2hM[4] : +h2hM[2] } : null;
  const fForm = readForm(fT.form, v), dForm = readForm(dT.form, v);
  const pros: Point[] = [], cons: Point[] = [];

  /* --- strength --- */
  if (elo) {
    const gap = elo.f - elo.d, w = N.push("Team strength (Elo)");
    if (!draw && gap >= 20) pros.push({ key: "strength", weight: w + 0.02, say: () =>
      gap >= 140 && band <= 1 ? v.pick([`On paper, ${F} are clearly the better side.`, `${F} have been the stronger team over the longer run, by some distance.`, `Taken over a full season, ${F} are the better team.`, `${F} have the stronger track record by a fair way.`])
      : gap >= 250 ? v.pick([`${F} are simply on another level to ${Dg} right now.`, `There's a real gulf in quality here, and it's all in ${possessive(F)} favour.`, `On ability alone, ${F} are miles ahead.`])
      : gap >= 140 ? v.pick([`${F} are the better team, and it isn't especially close.`, `${F} have been the stronger side for a good while now, not just the last few weeks.`, `Over the longer run, ${F} have simply been the better team.`, `Week in, week out, ${F} have been the more convincing side.`, `${F} have more quality, and they've shown it consistently.`])
      : gap >= 60 ? v.pick([`${F} are a notch above ${Dg} in quality.`, `${F} have been the slightly better side over the longer term.`, `There's a modest but real gap in quality in ${possessive(F)} favour.`, `${F} have been a bit more consistent than ${Dg} over the season.`, `Look at the bigger picture and ${F} have been that little bit better.`])
      : v.pick([`There isn't much between them in quality, perhaps a touch in ${possessive(F)} favour.`, `On quality they're close, with ${F} maybe a fraction ahead.`, `These are two fairly similar sides, with ${F} slightly the stronger.`]) });
    if (draw && Math.abs(gap) < 70) pros.push({ key: "strength", weight: 0.3, say: () => v.pick([`These two are very evenly matched.`, `There's next to nothing between them in quality.`, `On ability, you'd struggle to split them.`]) });
    if (!draw && gap < -20) cons.push({ key: "strength", weight: Math.max(-w, 0) + 0.05, say: () => v.pick([`On paper ${Dg} are actually the stronger side, which is why this is far from a confident call.`, `${Dg} have been the better team over the longer run, so this is no sure thing.`, `Over a full season, ${Dg} have been the better side, so don't be surprised if they make a game of it.`, `It's worth remembering ${Dg} have the better long-term record, so this is far from settled.`]) });
  }

  /* --- home / away form --- */
  if (venue) {
    const [hHome, aAway] = venue;
    const fV = homeFav ? hHome : aAway, dV = homeFav ? aAway : hHome;
    const pv = N.push("Home / away form");
    if (!draw && pv > -0.02) {
      if (homeFav && fV >= 0.8) pros.push({ key: "venue", weight: pv + 0.03, say: () => v.pick([
        `At home, ${F} have been outscoring teams by ${goalMargin(fV)} a game.`,
        `${F} are tough to play at their place: they've been ${goalMargin(fV)} a game better than their visitors.`,
        `Home form is a big part of this. ${F} have been beating teams by ${goalMargin(fV)} a game on their own ground.`,
        `${possessive(F)} home record does a lot of the talking: ${goalMargin(fV)} a game better than whoever turns up.`,
        `Visitors have found ${F} hard work, and the home side have been ${goalMargin(fV)} a game better on average.`,
        `Few teams have enjoyed going to ${F}, who are ${goalMargin(fV)} a game up on their visitors at home.`,
      ]) + (dV <= -0.6 ? ` ${v.pick([`${Dg}, meanwhile, have been finishing ${goalMargin(dV)} a game down on their travels.`, `And ${Dg} haven't travelled well, coming off ${goalMargin(dV)} a game worse away from home.`])}` : "") });
      else if (!homeFav && fV >= 0.4) pros.push({ key: "venue", weight: pv + 0.03, say: () => v.pick([
        `${F} travel well⟨, too⟩: they've been ${goalMargin(fV)} a game better than their hosts away from home.`,
        `Playing away doesn't seem to bother ${F}, who have come out ${goalMargin(fV)} a game ahead on their travels.`,
        `${possessive(F)} away record is strong: ${goalMargin(fV)} a game better than the home side, on average.`,
        `${F} have been just as good on the road, finishing ${goalMargin(fV)} a game ahead.`,
      ]) });
      else if (dV <= -0.8) pros.push({ key: "venue", weight: pv + 0.02, say: () => homeFav
        ? v.pick([`${Dg} have had a hard time on the road, finishing ${goalMargin(dV)} a game behind on average.`, `Away from home, ${Dg} have been struggling, coming off ${goalMargin(dV)} a game worse.`, `${Dg} haven't been travelling well, and they've been ${goalMargin(dV)} a game down in away matches.`])
        : v.pick([`${Dg} haven't made much of home advantage⟨ either⟩, coming out ${goalMargin(dV)} a game worse off at their own ground.`, `${Dg} have been poor at home, losing out by ${goalMargin(dV)} a game on average.`, `Home hasn't been a fortress for ${Dg}: they've been ${goalMargin(dV)} a game worse than their visitors there.`, `${possessive(Dg)} home record is a real problem, ${goalMargin(dV)} a game down on average.`]) });
    }
    if (!draw && pv < -0.04) cons.push({ key: "venue", weight: -pv, say: () => homeFav
      ? (dV >= 0.3 ? v.pick([`${Dg} have been decent on the road, though, so this won't be a walkover.`, `The catch is that ${Dg} travel well, coming out ahead in their away games on average.`]) : `${possessive(F)} home form hasn't been as convincing as you'd expect, though.`)
      : (dV >= 0.5 ? v.pick([`${Dg} are strong at home, though, which makes this trickier than it looks.`, `The worry is ${possessive(Dg)} home form: they've been ${goalMargin(dV)} a game better than visitors there.`]) : `${possessive(F)} away form isn't great, which keeps this closer than it might be.`) });
    if (draw && Math.abs(hHome) < 0.6 && Math.abs(aAway) < 0.6) pros.push({ key: "venue", weight: 0.15, say: () => v.pick([`${H} haven't been dominant at home, and ${A} don't lose by much on the road.`, `Neither side's home or away record points to a clear winner.`]) });
  }

  /* --- recent form --- */
  const pr = N.push("Recent form");
  if (fForm && dForm) {
    const better = fForm.quality - dForm.quality;
    if (!draw && pr > -0.02 && better >= 0.1) pros.push({ key: "form", weight: pr + 0.04, say: () => fForm.quality >= 0.5
      ? v.pick([
        `${F} come into this having ${fForm.text}, while ${Dg} have ${dForm.text}.`,
        `Form is on ${possessive(F)} side⟨ as well⟩. They've ${fForm.text}; ${Dg} have ${dForm.text}.`,
        `⟨The recent results tell a similar story: |Look at recent results: ⟩${F} have ${fForm.text}, ${Dg} have ${dForm.text}.`,
        `${F} have ${fForm.text}, which is a lot better than ${possessive(Dg)} run.`,
        `${F} are in good shape, having ${fForm.text}.`,
        `⟨Recent results back that up: |⟩${F} have ${fForm.text}.`,
      ])
      : v.pick([
        `Neither side is flying, but ${possessive(Dg)} form is worse: they've ${dForm.text}.`,
        `${F} haven't been brilliant lately, but ${Dg} have ${dForm.text}.`,
        `Form isn't a strength for either side, though ${Dg} have it worse, having ${dForm.text}.`,
      ]) });
    else if (!draw && dForm.quality <= 0.27) pros.push({ key: "form", weight: pr + 0.02, say: () => v.pick([`${Dg} are struggling for results, having ${dForm.text}.`, `It doesn't help ${Dg} that they've ${dForm.text}.`]) });
    if (!draw && -better >= 0.15) cons.push({ key: "form", weight: Math.max(-pr, 0.05) + 0.03, say: () => v.pick([
      `The one worry is form: ${Dg} have ${dForm.text}, ${F} have ${fForm.text}.`,
      `${Dg} do arrive in better form, though, having ${dForm.text}.`,
      `Recent results are the catch. ${Dg} have ${dForm.text}.`,
    ]) });
    if (draw && Math.abs(better) <= 0.15) pros.push({ key: "form", weight: 0.2, say: () => v.pick([`Form doesn't separate them⟨ either⟩: ${H} have ${readForm(x.home.form, v)?.text}, ${A} have ${readForm(x.away.form, v)?.text}.`, `Their recent results are remarkably similar⟨, too⟩.`]) });
  } else if (recent && !draw && recent.f - recent.d >= 0.8) pros.push({ key: "form", weight: pr + 0.02, say: () => `${F} have been the better side over the last five games, by ${goalMargin(recent.f - recent.d)} a game.` });

  /* --- head-to-head --- */
  if (h2h && h2h.n >= 2) {
    const ph = N.push("Head-to-head");
    const all = h2h.n === 2 ? "both" : `all ${num(h2h.n)}`;
    if (!draw && h2h.f === h2h.n) pros.push({ key: "h2h", weight: ph + 0.03, say: () => v.pick([`${F} have won ${all} of the recent meetings between these two.`, `History is with them⟨, too⟩: ${all} of the last meetings went ${possessive(F)} way.`, `${Dg} haven't beaten ${F} in their last ${num(h2h.n)} meetings.`]) });
    else if (!draw && h2h.f > h2h.o && h2h.f >= 2) pros.push({ key: "h2h", weight: ph + 0.01, say: () => v.pick([`${F} usually come out on top in this fixture, winning ${num(h2h.f)} of the last ${num(h2h.n)}.`, `${F} have had the better of the recent meetings: ${num(h2h.f)} wins from ${num(h2h.n)}.`, `This fixture tends to go ${possessive(F)} way, with ${num(h2h.f)} wins in the last ${num(h2h.n)} meetings.`, `When these two meet, it's usually ${F} who win: ${num(h2h.f)} of the last ${num(h2h.n)}.`]) });
    if (!draw && h2h.o > h2h.f && h2h.o >= 2) cons.push({ key: "h2h", weight: Math.max(-ph, 0.03), say: () => v.pick([`${Dg} have had the better of this fixture lately, though, winning ${num(h2h.o)} of the last ${num(h2h.n)}.`, `Oddly, ${Dg} tend to do well against ${F}: ${num(h2h.o)} wins in the last ${num(h2h.n)} meetings.`]) });
    if (draw && h2h.d >= Math.ceil(h2h.n / 2)) pros.push({ key: "h2h", weight: 0.3, say: () => v.pick([`${cap(num(h2h.d))} of their last ${num(h2h.n)} meetings ended level.`, `This fixture has a habit of finishing all square: ${plural(h2h.d, "draw")} in the last ${num(h2h.n)}.`]) });
  }

  /* --- rest --- */
  if (rest && Math.abs(rest.f - rest.d) >= 2 && Math.min(rest.f, rest.d) <= 4) {
    const prest = N.push("Rest days");
    if (!draw && rest.f > rest.d) pros.push({ key: "rest", weight: prest + 0.02, say: () => v.pick([`${F} have⟨ also⟩ had ${num(rest.f)} days to prepare, against only ${num(rest.d)} for ${Dg}.`, `${Dg} are back out after just ${num(rest.d)} days, while ${F} have had ${num(rest.f)} to recover.`]) });
    if (!draw && rest.f < rest.d) cons.push({ key: "rest", weight: Math.max(-prest, 0.02), say: () => `${F} have had less time to recover, though: ${num(rest.f)} days to ${possessive(Dg)} ${num(rest.d)}.` });
  }

  /* --- table --- */
  const size = x.tableSize ?? 0;
  const lg = leagueIn(x.league);
  const table: Point | null = fT.pos && dT.pos ? {
    key: "table",
    weight: Math.abs(fT.pos - dT.pos) >= 6 || Math.min(fT.pos, dT.pos) <= 2 || (size > 0 && Math.max(fT.pos, dT.pos) > size - 3) ? 0.12 : 0.02,
    say: () => {
      const fp = fT.pos!, dp = dT.pos!;
      if (draw) return `${H} are ${tableSpot(x.home.pos!, size, v)} and ${A} ${tableSpot(x.away.pos!, size, v)}${Math.abs(fp - dp) <= 3 ? ", so there's little between them in the table either" : ""}.`;
      if (fp < dp) return v.pick([
        `${F} are ${tableSpot(fp, size, v)}, ${Dg} ${tableSpot(dp, size, v)}.`,
        `It's ${ordinal(fp)} against ${ordinal(dp)}${lg ? ` ${lg}` : ""}.`,
        `${Dg} are ${tableSpot(dp, size, v)}, while ${F} are ${tableSpot(fp, size, v)}.`,
        ...(dp - fp >= 8 ? [`There are ${num(dp - fp)} places between these two in the table${band >= 2 ? ", and it shows" : ""}.`] : []),
      ]);
      return v.pick([`${Dg} are higher in the table (${ordinal(dp)} to ${ordinal(fp)}), so picking ${F} goes slightly against the grain.`, `${Dg} are ${ordinal(dp)} and ${F} only ${ordinal(fp)}, so this pick goes against the table.`]);
    },
  } : null;

  /* --- goals --- */
  const goals = (): string | null => {
    if (x.pOver == null) return null;
    const hAtt = O.one("Home team attack", /score ([\d.]+) goals/), aAtt = O.one("Away team attack", /score ([\d.]+) goals/);
    const hDef = O.one("Home team defence", /concede ([\d.]+) goals/), aDef = O.one("Away team defence", /concede ([\d.]+) goals/);
    const lgAvg = O.one("League scoring level", /average ([\d.]+) goals/);
    const clause = (team: string, att: number | null, def: number | null, high: boolean) => {
      const a = att != null && (high ? att >= 1.6 : att <= 1.2), d = def != null && (high ? def >= 1.6 : def <= 1.0);
      if (a && d) return `${team} score ${perGame(att!)} a game and concede ${perGame(def!, false)}`;
      if (a) return high ? `${team} score ${perGame(att!)} a game` : `${team} only score ${perGame(att!)} a game`;
      if (d) return high ? `${team} let in ${perGame(def!)} a game` : `${team} concede ${perGame(def!)} a game`;
      return null;
    };
    if (x.pOver >= 0.62) {
      const cs = [clause(H, hAtt, hDef, true), clause(A, aAtt, aDef, true)].filter(Boolean) as string[];
      const why = cs.length ? cs.join(", and ") : lgAvg != null && lgAvg >= 2.9 ? `games ${lg || "in this league"} are averaging ${perGame(lgAvg)}` : null;
      return why ? v.pick([`There should be goals in it⟨, too⟩: ${why}.`, `Expect a fairly open game: ${why}.`, `Goals shouldn't be in short supply. ${cap(why)}.`]) : v.pick([`I'd expect goals in this one.`, `It has the look of an open game.`]);
    }
    if (x.pOver <= 0.42) {
      const cs = [clause(H, hAtt, hDef, false), clause(A, aAtt, aDef, false)].filter(Boolean) as string[];
      const why = cs.join(", and ");
      return why ? v.pick([`Don't expect a lot of goals: ${why}.`, `This could be a tight, cagey one. ${cap(why)}.`]) : v.pick([`I wouldn't expect many goals.`, `It may well be a low-scoring game.`]);
    }
    return null;
  };

  /* --- verdicts --- */
  const openers: Record<number, string[]> = {
    3: [`${F} should have far too much for ${Dg}.`, `Hard to look past ${F} here.`, `This looks like a comfortable one for ${F}.`, `${F} are big favourites, and with good reason.`, `It would be a real shock if ${F} didn't win this.`],
    2: [`${F} are the side to go with here.`, `I fancy ${F} in this one.`, `${F} should come out on top.`, `${F} look the more likely winners.`, `I'm siding with ${F}.`, `${F} for me.`, `I'd make ${F} favourites, and fairly clear ones.`],
    1: [`I lean towards ${F}, but this could be close.`, `${F} get the nod, though not by much.`, `A slight edge to ${F} here.`, `This is close, but ${F} have a bit more going for them.`, `${F} are narrow favourites.`, `It's tight, but I'd rather be with ${F}.`],
    0: [`This is a tough one to call, but ${F} edge it.`, `Very little in this one. If pushed, I'd go ${F}.`, `A real toss-up, with ${F} marginally preferred.`, `Plenty of ways this could go, but ${F} are the slight pick.`, `It's hard to be confident either way here. ${F}, just.`, `Three results are all in play, with ${F} a fraction ahead.`, `Not one to feel strongly about, but ${F} shade it.`],
  };
  const closers: Record<number, string[]> = {
    3: [`${F} to win, and it would be a surprise if they didn't.`, `It's hard to see anything other than a ${F} win.`, `${F} should take the points.`],
    2: [`${F} have enough to see this through.`, `Put together, that's why ${F} are my pick.`, `${F} should get the job done.`, `${Dg} could make it awkward, but ${F} have the quality to come out on top.`],
    1: [`It's close, but ${F} get my vote.`, `${F} to edge it, though I wouldn't be shocked by a different result.`, `${F}, narrowly.`, `On balance, ${F}.`, `Enough there to lean ${F}, but only just.`],
    0: [`${F} by a whisker, but a draw wouldn't surprise anyone.`, `Marginally ${F}, though this is wide open.`, `I'll go ${F}, but without much confidence.`, `A slight lean to ${F}, with a draw very much in the mix.`, `${F}, just, though any result is possible.`, `If I have to choose, ${F}. Barely.`],
  };
  const drawOpen = [`Hard to split these two.`, `This has the feel of a draw about it.`, `I can't separate ${H} and ${A}.`, `A stalemate looks the most likely outcome here.`];
  const drawClose = [`A draw looks the sensible call.`, `A point apiece feels about right.`, `I'd settle for honours even.`, `Neither side looks good enough to beat the other, so a draw it is.`];
  const question = [`Can ${Dg} cause an upset? It's hard to see it.`, `Is there a way for ${Dg} to get something here? Not much of one.`];

  /* --- assemble --- */
  const sorted = pros.sort((a, b) => b.weight - a.weight);
  const want = Math.min(sorted.length, v.pick([1, 2, 2, 3, 3]));
  const top = sorted.slice(0, want);
  const chosen = v.chance(0.6) ? top : v.shuffle(top);
  if (table && table.weight > 0.05 && chosen.length < 3 && v.chance(0.55)) chosen.splice(v.chance(0.4) ? 0 : chosen.length, 0, table);
  const con = cons.sort((a, b) => b.weight - a.weight)[0];
  const useCon = !!con && (con.weight > 0.08 || (band <= 1 && v.chance(0.7)) || v.chance(0.3));
  const goalRaw = v.chance(x.pOver != null && (x.pOver >= 0.7 || x.pOver <= 0.35) ? 0.8 : 0.4) ? goals() : null;
  const body = chosen.map((p, i) => flow(p.say(i === 0), i === 0));
  const goalLine = goalRaw ? flow(goalRaw, body.length === 0) : null;
  const conLine = useCon ? flow(con.say(false), false) : null;
  const score = !goalLine && x.likely && !draw && v.chance(0.35)
    ? v.pick([` Something like ${homeFav ? `${x.likely[0]}-${x.likely[1]}` : `${x.likely[1]}-${x.likely[0]} to ${F}`} feels about right.`, ` I'd go ${homeFav ? `${x.likely[0]}-${x.likely[1]}` : `${x.likely[1]}-${x.likely[0]} to ${F}`}.`])
    : "";

  if (draw) {
    return v.chance(0.4)
      ? para([v.pick(drawOpen), ...body, goalLine, v.chance(0.5) && v.pick(drawClose)])
      : para([...body, goalLine, v.pick(drawClose)]);
  }
  const style = band >= 3 && v.chance(0.25) ? "question" : v.pick(["verdict", "verdict", "reason", "reason"]);
  let out: string;
  if (style === "question") out = para([v.pick(question), ...body, conLine, goalLine]);
  else if (style === "verdict") out = para([v.pick(openers[band]), ...body, conLine, goalLine]);
  else out = para([...body, conLine, goalLine, v.pick(closers[band])]);
  if (!out.includes(F)) out = para([out, v.pick(closers[band])]);
  return out + score;
}

/* ============================== basketball ============================== */

export interface BasketballInput {
  id: string;
  home: TeamFacts; away: TeamFacts;
  pHome: number;
  factors?: RawFactor[];
  leagueSize?: number;
}

const nick = (n: string) => (n.endsWith("Trail Blazers") ? "Trail Blazers" : n.split(" ").slice(-1)[0]);
const city = (n: string) => n.slice(0, n.length - nick(n).length).trim() || n;

export function basketballCommentary(x: BasketballInput): string {
  const v = new Voice(x.id + "|bb");
  const homeFav = x.pHome >= 0.5;
  const p = Math.max(x.pHome, 1 - x.pHome);
  const fT = homeFav ? x.home : x.away, dT = homeFav ? x.away : x.home;
  const sameCity = city(fT.name) === city(dT.name);
  const multi = fT.name.includes(" ") && dT.name.includes(" ");
  /** "the Spurs" in running text; the city for openers and closers. */
  const F = multi ? `the ${nick(fT.name)}` : fT.name, Dg = multi ? `the ${nick(dT.name)}` : dT.name;
  const Fc = multi && !sameCity ? city(fT.name) : F, Dc = multi && !sameCity ? city(dT.name) : Dg;
  const N = notes(x.factors, x.home.name, x.away.name);
  const forFav = (pr: [number, number] | null) => (pr ? (homeFav ? { f: pr[0], d: pr[1] } : { f: pr[1], d: pr[0] }) : null);
  const margin10 = forFav(N.pair("Recent form", /§H ([+-]?[\d.]+), §A ([+-]?[\d.]+)/));
  const elo = forFav(N.pair("Team strength (Elo)", /§H (\d+), §A (\d+)/));
  const rest = forFav(N.pair("Rest", /§H (\d+) days?, §A (\d+) days?/));
  const rec = (t: TeamFacts) => { const m = t.record?.match(/(\d+)-(\d+)/); return m ? { w: +m[1], l: +m[2] } : null; };
  const fr = rec(fT), dr = rec(dT);
  const fForm = readForm(fT.form, v, false), dForm = readForm(dT.form, v, false);
  const size = x.leagueSize ?? 30;
  const pts = (n: number) => { const r = Math.max(1, Math.round(Math.abs(n))); return `${num(r)} point${r === 1 ? "" : "s"}`; };
  const pros: Point[] = [], cons: Point[] = [];

  if (fr && fT.rank) {
    const r = fT.rank;
    if (r <= 3) pros.push({ key: "record", weight: 0.25, say: () => v.pick([
      `${cap(F)} have ${r === 1 ? "the best record in the league" : `the ${place(r)}-best record in the league`} at ${fr.w}-${fr.l}.`,
      `At ${fr.w}-${fr.l}, ${F} are one of the teams everyone is chasing this season.`]) });
    else if (r <= 8) pros.push({ key: "record", weight: 0.15, say: () => v.pick([`${cap(F)} are ${fr.w}-${fr.l}, ${ordinal(r)} in the league.`, `${cap(F)} have been one of the better teams this season at ${fr.w}-${fr.l}.`]) });
  }
  if (dr && dT.rank && dT.rank > size - 6) pros.push({ key: "record", weight: 0.2, say: () => dr.w <= 6
    ? v.pick([`${cap(Dg)} have won just ${num(dr.w)} of ${dr.w + dr.l} games all season.`, `It's been a miserable season for ${Dg}: ${dr.w}-${dr.l}.`, `${cap(Dg)} are ${dr.w}-${dr.l}, and wins have been very hard to come by.`, `At ${dr.w}-${dr.l}, ${Dg} are one of the league's strugglers.`])
    : v.pick([`${cap(Dg)} are ${dr.w}-${dr.l}, down near the bottom of the league.`, `${cap(Dg)} sit ${ordinal(dT.rank!)} of ${size}, and it shows.`]) });
  if (fT.rank && dT.rank && fT.rank > dT.rank + 4) cons.push({ key: "record", weight: 0.12, say: () => `${cap(Dg)} actually have the better record (${dT.record} to ${fT.record}), so this isn't straightforward.` });

  if (margin10) {
    const pm = N.push("Recent form");
    if (margin10.f >= 3 && pm > -0.02) pros.push({ key: "margin", weight: pm + 0.08, say: () => v.pick([
      `Over their last ten, ${F} have been winning by around ${pts(margin10.f)} a night.`,
      `${cap(F)} have been beating teams by about ${pts(margin10.f)} a game over their last ten.`]) + (margin10.d <= -3 ? ` ${cap(Dg)}, by contrast, have been losing by ${pts(margin10.d)} a game in that stretch.` : "") });
    else if (margin10.d <= -4 && pm > -0.02) pros.push({ key: "margin", weight: pm + 0.06, say: () => v.pick([`${cap(Dg)} have been getting beaten by around ${pts(margin10.d)} a game lately.`, `Recent games haven't been kind to ${Dg}, who are losing by ${pts(margin10.d)} a night over their last ten.`]) });
    if (margin10.d - margin10.f >= 3) cons.push({ key: "margin", weight: Math.max(-pm, 0.05) + 0.03, say: () => v.pick([`The flip side is that ${Dg} have been playing better lately, ${margin10.d > 0 ? `winning by ${pts(margin10.d)} a game` : `with a better points margin`} over their last ten.`, `${cap(Dg)} have been sharper over the last ten games, though, so don't rule out a fight.`]) });
  }
  if (fForm && dForm) {
    if (fForm.quality >= 0.8 && fForm.quality > dForm.quality) pros.push({ key: "form", weight: 0.12, say: () => v.pick([`${cap(F)} are rolling⟨, too⟩, having ${fForm.text}.`, `${cap(F)} come in hot: they've ${fForm.text}.`]) });
    if (dForm.quality <= 0.2) pros.push({ key: "form", weight: 0.1, say: () => v.pick([`${cap(Dg)} have ${dForm.text}.`, `It doesn't help that ${Dg} have ${dForm.text}.`]) });
    if (dForm.quality >= 0.8 && dForm.quality > fForm.quality) cons.push({ key: "form", weight: 0.08, say: () => `${cap(Dg)} are in good form, though, having ${dForm.text}.` });
  }
  const ph = N.push("Home court");
  if (homeFav && ph > 0.05) pros.push({ key: "home", weight: ph * 0.5, say: () => v.pick([`${cap(F)} are⟨ also⟩ at home, which counts for plenty in this league.`, `Home court is on ${possessive(F)} side⟨ as well⟩.`, `Playing at home helps ${F}⟨, too⟩.`]) });
  if (!homeFav) cons.push({ key: "home", weight: 0.06, say: () => v.pick([`${cap(Dg)} do have home court, which keeps it interesting.`, `${cap(F)} will have to do it on the road, mind.`]) });
  if (elo && elo.f - elo.d >= 60 && N.push("Team strength (Elo)") > 0) pros.push({ key: "strength", weight: N.push("Team strength (Elo)"), say: () => v.pick([`Over a longer stretch, ${F} have simply been the better team.`, `Look beyond the last few games and ${F} have been the stronger side all along.`, `Across the season and beyond, ${F} have been the more reliable team.`, `${cap(F)} have the better track record, and not just recently.`]) });
  if (rest && rest.f !== rest.d && Math.min(rest.f, rest.d) <= 1) {
    if (rest.d < rest.f) pros.push({ key: "rest", weight: 0.07, say: () => `${cap(Dg)} are⟨ also⟩ on ${rest.d === 0 ? "no rest at all" : "just a day's rest"}, while ${F} have had ${plural(rest.f, "day")}.` });
    else cons.push({ key: "rest", weight: 0.07, say: () => `${cap(F)} are on ${rest.f === 0 ? "no rest" : "only a day's rest"}, which could catch up with them late on.` });
  }
  if (fr && !pros.some((q) => q.key === "record")) pros.push({ key: "record", weight: 0.01, say: () => `${cap(F)} are ${fr.w}-${fr.l} on the season${dr ? `, ${Dg} ${dr.w}-${dr.l}` : ""}.` });

  const band = p >= 0.75 ? 3 : p >= 0.63 ? 2 : p >= 0.55 ? 1 : 0;
  const openers: Record<number, string[]> = {
    3: [`${Fc} should handle this.`, `This looks like a good night for ${F}.`, `Hard to see ${Dc} keeping up with ${Fc}.`, `${Fc} are clear favourites here.`],
    2: [`I like ${Fc} here.`, `${Fc} are the pick.`, `${Fc} should get this done.`, `Give me ${Fc} in this one.`],
    1: [`Slight lean to ${Fc}.`, `${Fc} get the nod, but it's close.`, `I'd go ${Fc}, without much conviction.`],
    0: [`Coin-flip game, this, but I'd lean ${Fc}.`, `Genuinely hard to call. If I must, ${Fc}.`],
  };
  const closers: Record<number, string[]> = {
    3: [`${cap(F)} should win this comfortably.`, `Expect ${F} to take care of business.`],
    2: [`${Fc} to win.`, `That's enough for me to side with ${F}.`, `${cap(F)} should have too much down the stretch.`],
    1: [`${Fc}, narrowly.`, `${Fc} by a few, but it could easily swing.`],
    0: [`If I had to pick, ${Fc}, but it could go either way.`, `Marginally ${Fc}.`],
  };
  const chosen = pros.sort((a, b) => b.weight - a.weight).slice(0, v.pick([1, 2, 2, 3]));
  const ordered = v.chance(0.3) ? v.shuffle(chosen) : chosen;
  const con = cons.sort((a, b) => b.weight - a.weight)[0];
  const conLine = con && (band <= 1 || v.chance(0.45)) ? flow(con.say(false), false) : null;
  const body = ordered.map((c, i) => flow(c.say(i === 0), i === 0));
  return v.chance(0.5)
    ? para([v.pick(openers[band]), ...body, conLine])
    : para([...body, conLine, v.pick(closers[band])]);
}

/* ============================== tennis ============================== */

export interface TennisInput {
  id: string; surface: string;
  fav: { name: string; rank?: number; form?: FormResult[] };
  other: { name: string; rank?: number; form?: FormResult[] };
  p: number; straightSets: boolean;
  /** Season stats, favourite first. */
  stats: { label: string; fav: number; other: number }[];
  h2h?: [number, number]; // favourite wins, other wins
}

const surname = (n: string) => n.split(" ").slice(-1)[0];

export function tennisCommentary(x: TennisInput): string {
  const v = new Voice(x.id + "|tn");
  const F = surname(x.fav.name), O = surname(x.other.name);
  const surf = x.surface.toLowerCase();
  const on = surf.startsWith("hard") ? "on a hard court" : surf.startsWith("clay") ? "on clay" : surf.startsWith("grass") ? "on grass" : surf.startsWith("indoor") || surf.includes("indoor") ? "indoors" : `on ${surf}`;
  const stat = (label: string) => x.stats.find((st) => st.label === label);
  const band = x.p >= 0.72 ? 2 : x.p >= 0.58 ? 1 : 0;
  const open = v.pick(band === 2
    ? [`${x.fav.name} should be too good for ${x.other.name} here.`, `This looks a good match-up for ${x.fav.name}.`, `${x.fav.name} is a clear favourite.`, `I'd be surprised if ${x.fav.name} didn't win this.`]
    : band === 1 ? [`${x.fav.name} is the one to side with.`, `I'd expect ${x.fav.name} to come through this.`, `${x.fav.name} has the edge.`, `${x.fav.name} gets my vote.`]
    : [`Tight one. ${x.fav.name} just about gets the nod.`, `Not much between them, but I lean ${x.fav.name}.`, `This could go either way, though ${x.fav.name} shades it.`]);
  const serve = stat("1st serve pts won"), ret = stat("Return pts won"), bp = stat("Break points saved"), aces = stat("Aces per match");
  const pros: string[] = [], cons: string[] = [];
  if (serve && serve.fav - serve.other >= 3) pros.push(v.pick([`${F} has been more solid behind the first serve this season, winning ${serve.fav}% of those points to ${possessive(O)} ${serve.other}%.`, `The serve could be the difference: ${F} wins ${serve.fav}% of first-serve points, ${O} ${serve.other}%.`]));
  if (ret && ret.fav - ret.other >= 3) pros.push(v.pick([`${F} is the better returner⟨ too⟩, taking ${ret.fav}% of return points.`, `On return, ${F} has the upper hand (${ret.fav}% of points won against ${ret.other}%).`]));
  if (aces && aces.fav - aces.other >= 3) pros.push(`${F}⟨ also⟩ hits more aces, about ${aces.fav} a match to ${possessive(O)} ${aces.other}.`);
  if (x.fav.rank && x.other.rank && x.other.rank - x.fav.rank >= 8) pros.push(v.pick([`There's a big ranking gap⟨ as well⟩: ${ordinal(x.fav.rank)} against ${ordinal(x.other.rank)}.`, `${F} is ranked ${x.fav.rank}, ${O} ${x.other.rank}.`]));
  if (x.h2h && x.h2h[0] > x.h2h[1] && x.h2h[0] >= 2) pros.push(v.pick([`${F} leads their head-to-head ${x.h2h[0]}-${x.h2h[1]}.`, `${F} has had the better of their meetings, ${x.h2h[0]}-${x.h2h[1]}.`]));
  if (x.h2h && x.h2h[1] > x.h2h[0]) cons.push(`Worth noting that ${O} leads the head-to-head ${x.h2h[1]}-${x.h2h[0]}.`);
  if (bp && bp.other - bp.fav >= 4) cons.push(`${O} has been tougher under pressure, saving ${bp.other}% of break points, so expect some tense service games.`);
  const of = readForm(x.other.form, v, false);
  if (of && of.quality >= 0.8) cons.push(`${O} arrives in form, though, having ${of.text.replace(/their/g, "the")}.`);
  const body = v.shuffle(pros).slice(0, v.pick([1, 2, 2, 3])).map((t, i) => flow(t, i === 0));
  const con = cons.length && (band <= 1 || v.chance(0.5)) ? v.pick(cons) : null;
  const close = v.pick(x.straightSets
    ? [`${cap(on)}, I'd expect ${F} in straight sets.`, `${F} in two sets looks the likeliest outcome.`, `I don't see this needing a third set.`]
    : [`It could well go the distance, but ${F} should edge the big moments.`, `Expect a fight, probably three sets, with ${F} coming through.`, `Three sets wouldn't surprise me, but ${F} should get there ${on}.`]);
  return para([open, ...body, con, close]);
}

/* ============================== golf ============================== */

type SG = { ott: number; app: number; arg: number; putt: number };
export interface GolfInput {
  id: string; event: string; course: string; status: "upcoming" | "live" | "finished";
  pick: { name: string; winPct: number; score: number; sg: SG };
  leader: { name: string; score: number };
  /** Strokes-gained figures for the other contenders the model rates, to rank the pick against. */
  field: SG[];
  women?: boolean;
}

export function golfCommentary(x: GolfInput): string {
  const v = new Voice(x.id + "|gf");
  const P = x.pick.name, S = surname(P);
  const [he, his, He] = x.women ? ["she", "her", "She"] : ["he", "his", "He"];
  const toPar = (n: number) => (n === 0 ? "level par" : n < 0 ? `${-n} under` : `${n} over`);
  const area: Record<keyof SG, string> = { ott: "off the tee", app: `with ${his} approach play`, arg: "around the greens", putt: "on the greens" };
  const keys = Object.keys(area) as (keyof SG)[];
  const best = [...keys].sort((a, b) => x.pick.sg[b] - x.pick.sg[a])[0];
  const leadsField = x.field.every((f) => f[best] <= x.pick.sg[best]);
  const lines: string[] = [v.pick([`${P} is the player to follow at the ${x.event}.`, `My pick for the ${x.event} is ${P}.`, `${P} is the one I'd pick at ${x.course}.`, `If I had to name one winner this week, it's ${P}.`])];
  if (x.status === "live") lines.push(x.leader.name === P
    ? v.pick([`${He}'s leading at ${toPar(x.pick.score)}.`, `${He}'s out in front at ${toPar(x.pick.score)}.`, `${He} sits top of the leaderboard at ${toPar(x.pick.score)}.`])
    : v.pick([`${surname(x.leader.name)} leads at ${toPar(x.leader.score)}, but ${S} is ${toPar(x.pick.score)} and well placed.`, `${He}'s ${toPar(x.pick.score)}, ${plural(x.pick.score - x.leader.score, "shot")} behind ${surname(x.leader.name)}.`]));
  if (x.status === "finished") lines.push(x.leader.name === P
    ? v.pick([`${He} finished top at ${toPar(x.pick.score)}.`, `${He} ended the week at ${toPar(x.pick.score)}, top of the leaderboard.`])
    : `${He} finished ${toPar(x.pick.score)}, ${plural(x.pick.score - x.leader.score, "shot")} behind ${surname(x.leader.name)}.`);
  lines.push(v.pick([
    `What stands out is how much ${he}'s gaining ${area[best]}${leadsField ? ", where nobody else near the top is doing better" : ""}.`,
    `${possessive(S)} biggest strength has been ${area[best].replace(/^with /, "")}${leadsField ? ", the best of the leading contenders" : ""}.`,
  ]));
  const weak = keys.find((k2) => x.pick.sg[k2] < 0);
  if (weak && v.chance(0.7)) lines.push(weak === "putt"
    ? v.pick([`The putter is the one worry: it's been costing ${x.women ? "her" : "him"} a little.`, `If there's a weakness, it's the putting, which has been slightly below par.`])
    : `If anything, ${he}'s been dropping a little ${area[weak].replace(/^with /, "")}, so there's room to improve.`);
  const pctTxt = Math.round(x.pick.winPct);
  lines.push(x.status === "finished"
    ? (x.leader.name === P && v.chance(0.5) ? `Not bad, given ${S} had only about a ${pctTxt}% chance going in: golf is rarely that predictable.` : `Even as favourite, ${S} was only around ${pctTxt}% to win going in, which shows how open golf is.`)
    : v.pick([`Golf is never certain, and even as favourite ${S} is only about ${pctTxt}% to win.`, `Around a ${pctTxt}% chance may not sound much, but in a full field it's a strong one.`]));
  return para(lines);
}
