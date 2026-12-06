/**
 * "My prediction": a plain-language case built only from facts in the feed (head-to-head
 * scores, each team's last 10 league results, league positions), ending in a clear call
 * taken from the model's own probabilities: a result (win, or win-or-draw when it is
 * closer) and, when one is strong, a goals call (over 1.5 / 2.5, under 2.5, both teams
 * to score). Nothing here changes a probability; it only chooses what to say about them.
 */
import { proseName } from "./commentary";

export type PickKind = "win" | "dc" | "o15" | "o25" | "u25" | "btts" | "bttsNo";
export interface Pick { kind: PickKind; label: string; pct: number; estimate?: boolean }
export interface MyPrediction { reasons: string[]; picks: Pick[]; text: string }

type Tag = "H" | "A" | "D" | "goals" | "few" | "btts" | "nobtts";
interface Fact { text: string; tags: Tag[]; weight: number; streak?: { team: string; n: number } }
interface Game { home: boolean; gf: number; ga: number }

export interface MyPickInput {
  id: string;
  home: { name: string; position?: number }; away: { name: string; position?: number };
  /** Head-to-head, newest first, with display names as in the fixture. */
  h2h: { home: string; away: string; score: string; winner: "home" | "away" | "draw" }[];
  /** Last league games, newest first: "H2-1", "A0-0". */
  recent?: { home: string[]; away: string[] };
  pHome: number; pDraw: number; pAway: number;
  /** Over 2.5 (model) and the estimates from the same expected goals; absent without a goals model. */
  goals?: { o25: number; o15: number; btts: number };
  /** The likely score shown on the card: goals calls must agree with it. */
  likely?: [number, number];
}

const parse = (s: string): Game | null => {
  const m = /^([HA])(\d+)-(\d+)$/.exec(s);
  return m ? { home: m[1] === "H", gf: +m[2], ga: +m[3] } : null;
};
const ordinal = (n: number) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const pct = (x: number) => Math.round(x * 100);
const words = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const num = (n: number) => (n <= 10 ? words[n] : String(n));

function seeded(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  const seen = new Map<string, number>();
  // With a key, the second use of the same sentence in one prediction takes the next wording.
  return <T,>(xs: T[], key?: string): T => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const i = key && seen.has(key) ? (seen.get(key)! + 1) % xs.length : h % xs.length;
    if (key) seen.set(key, i);
    return xs[i];
  };
}

/* ------------------------------ facts ------------------------------ */

function h2hFacts(x: MyPickInput, H: string, A: string, pick: <T>(xs: T[], key?: string) => T): Fact[] {
  const ms = x.h2h.map((m) => {
    const [a, b] = m.score.split("-").map(Number);
    const homeFirst = m.home === x.home.name;
    const winner = m.winner === "draw" ? "D" : (m.winner === "home") === homeFirst ? "H" : "A";
    return { hg: homeFirst ? a : b, ag: homeFirst ? b : a, winner, score: m.score };
  }).filter((m) => Number.isFinite(m.hg) && Number.isFinite(m.ag));
  const n = ms.length;
  if (!n) return [];
  const out: Fact[] = [];
  const w = { H: ms.filter((m) => m.winner === "H").length, A: ms.filter((m) => m.winner === "A").length, D: ms.filter((m) => m.winner === "D").length };
  if (n < 3) {
    const last = ms[0];
    const [hi, lo] = [Math.max(last.hg, last.ag), Math.min(last.hg, last.ag)];
    out.push(last.winner === "D"
      ? { text: `The last time these two met it finished ${hi}-${lo}.`, tags: ["D"], weight: 0.5 }
      : { text: `${last.winner === "H" ? H : A} won the last meeting ${hi}-${lo}.`, tags: [last.winner as Tag], weight: 0.6 });
  } else {
    const top: "H" | "A" = w.H >= w.A ? "H" : "A";
    const k = w[top], X = top === "H" ? H : A, Y = top === "H" ? A : H;
    if (k === n) out.push({ text: `${X} have won all of the last ${num(n)} meetings with ${Y}.`, tags: [top], weight: 1.6 });
    else if (k >= 3 && k / n >= 0.6) out.push({ text: pick([`${X} have won ${num(k)} of the last ${num(n)} meetings with ${Y}.`, `${X} have the better of this fixture, with ${num(k)} wins from the last ${num(n)} meetings.`]), tags: [top], weight: 1.3 });
    else if (w.D >= 2 && w.D >= n / 2) out.push({ text: `${cap(num(w.D))} of the last ${num(n)} meetings have ended level.`, tags: ["D"], weight: 1.1 });
    else out.push({ text: `There is little between them lately: of the last ${num(n)} meetings, ${H} won ${num(w.H)}, ${A} won ${num(w.A)}${w.D ? ` and ${num(w.D)} ${w.D === 1 ? "was a draw" : "were draws"}` : ""}.`, tags: ["D"], weight: 0.6 });

    const both = ms.filter((m) => m.hg > 0 && m.ag > 0).length;
    const over = ms.filter((m) => m.hg + m.ag >= 3).length;
    if (both === n) out.push({ text: `Both teams have scored in each of the last ${num(n)} meetings.`, tags: ["btts", "goals"], weight: 1.5 });
    else if (both >= n - 1 && both >= 3) out.push({ text: `Both teams scored in ${num(both)} of the last ${num(n)} meetings.`, tags: ["btts", "goals"], weight: 1.2 });
    else if (both <= 1) out.push({ text: both === 0 ? `At least one side has kept a clean sheet in each of the last ${num(n)} meetings.` : `Only one of the last ${num(n)} meetings saw both teams score.`, tags: ["nobtts", "few"], weight: 1.2 });
    if (over >= n - 1 && over >= 3) out.push({ text: over === n ? `All of the last ${num(n)} meetings had three goals or more.` : `${cap(num(over))} of the last ${num(n)} meetings had three goals or more.`, tags: ["goals"], weight: 1.2 });
    else if (over <= 1) out.push({ text: over === 0 ? `None of the last ${num(n)} meetings had more than two goals.` : `Just one of the last ${num(n)} meetings had more than two goals.`, tags: ["few"], weight: 1.1 });
  }
  return out;
}

function teamFacts(games: Game[], X: string, side: "H" | "A", pick: <T>(xs: T[], key?: string) => T): Fact[] {
  const out: Fact[] = [];
  const opp: Tag = side === "H" ? "A" : "H";
  const last5 = games.slice(0, 5);
  if (last5.length >= 4) {
    const n = last5.length, w = last5.filter((g) => g.gf > g.ga).length, l = last5.filter((g) => g.gf < g.ga).length, d = n - w - l;
    if (w >= 4) out.push({ text: pick([`${X} have won ${num(w)} of their last ${num(n)} games.`, `${X} are in good form, with ${num(w)} wins from their last ${num(n)}.`], "form"), tags: [side], weight: 1.2 });
    else if (l === 0) out.push({ text: `${X} are unbeaten in their last ${num(n)} (${count(w, "win")}, ${count(d, "draw")}).`, tags: [side, "D"], weight: 1.1 });
    else if (w === 0 && l >= 3) out.push({ text: pick([`${X} haven't won in their last ${num(n)}, losing ${num(l)} of them.`, `${X} are without a win in ${num(n)} games, with ${num(l)} defeats.`], "nowin"), tags: [opp], weight: 1.1 });
    else if (l >= 4) out.push({ text: pick([`${X} have lost ${num(l)} of their last ${num(n)} games.`, `${X} have been beaten in ${num(l)} of their last ${num(n)}.`], "lost"), tags: [opp], weight: 1.1 });

    const scored = last5.filter((g) => g.gf > 0).length;
    let streak = 0; for (const g of games) { if (g.gf > 0) streak++; else break; }
    const clean = last5.filter((g) => g.ga === 0).length;
    const both = last5.filter((g) => g.gf > 0 && g.ga > 0).length;
    const over = last5.filter((g) => g.gf + g.ga >= 3).length;
    if (streak >= 5) out.push({ text: pick([`${X} have scored in each of their last ${num(streak)} games.`, `${X} have found the net in every one of their last ${num(streak)} games.`], "scored"), tags: ["btts", "goals"], weight: 1, streak: { team: X, n: streak } });
    else if (n - scored >= 3) out.push({ text: pick([`${X} have failed to score in ${num(n - scored)} of their last ${num(n)}.`, `${X} have drawn a blank in ${num(n - scored)} of their last ${num(n)} games.`], "blank"), tags: ["few", "nobtts", opp], weight: 1 });
    if (clean >= 3) out.push({ text: `${X} have kept ${num(clean)} clean sheets in their last ${num(n)}.`, tags: ["nobtts", "few"], weight: 0.9 });
    if (both >= 4) out.push({ text: both === n ? `Both teams have scored in all of ${X}'s last ${num(n)} games.` : `Both teams have scored in ${num(both)} of ${X}'s last ${num(n)} games.`, tags: ["btts", "goals"], weight: 0.9 });
    else if (over >= 4) out.push({ text: over === n ? `All of ${X}'s last ${num(n)} games had three goals or more.` : `${cap(num(over))} of ${X}'s last ${num(n)} games had three goals or more.`, tags: ["goals"], weight: 0.9 });
  }
  // Home record for the home side, away record for the away side.
  const venue = games.filter((g) => g.home === (side === "H")).slice(0, 5);
  if (venue.length >= 3) {
    const n = venue.length, w = venue.filter((g) => g.gf > g.ga).length, l = venue.filter((g) => g.gf < g.ga).length;
    const where = side === "H" ? "home" : "away";
    if (w >= n - 1 && w >= 3) out.push({ text: side === "H" ? `${X} have won ${num(w)} of their last ${num(n)} home games.` : `${X} have won ${num(w)} of their last ${num(n)} away games.`, tags: [side], weight: 1.2 });
    else if (l === 0) out.push({ text: side === "H" ? `${X} are unbeaten in their last ${num(n)} at home.` : `${X} are unbeaten in their last ${num(n)} away from home.`, tags: [side, "D"], weight: 1 });
    else if (w === 0) out.push({ text: `${X} haven't won any of their last ${num(n)} ${where} games.`, tags: [opp], weight: 1 });
    else if (l >= n - 1 && l >= 3) out.push({ text: `${X} have lost ${num(l)} of their last ${num(n)} ${where} games.`, tags: [opp], weight: 1 });
  }
  return out;
}

const count = (n: number, noun: string) => (n === 0 ? `no ${noun}s` : `${num(n)} ${noun}${n === 1 ? "" : "s"}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ------------------------------ the call ------------------------------ */

const CONFLICT: Record<Tag, Tag | null> = { btts: "nobtts", nobtts: "btts", goals: "few", few: "goals", H: null, A: null, D: null };

function choosePicks(x: MyPickInput, H: string, A: string, facts: Fact[]): Pick[] {
  const favHome = x.pHome >= x.pAway;
  const F = favHome ? H : A, pf = favHome ? x.pHome : x.pAway;
  const drawPick = x.pDraw > x.pHome && x.pDraw > x.pAway;
  const result: Pick = !drawPick && pf >= 0.55
    ? { kind: "win", label: `${F} to win`, pct: pct(pf) }
    : { kind: "dc", label: `${F} win or draw`, pct: pct(pf + x.pDraw) };

  // Goals call: the first strong one that no strong fact contradicts.
  let goals: Pick | null = null;
  const g = x.goals;
  if (g) {
    const options: (Pick | null)[] = [
      g.btts >= 0.58 ? { kind: "btts", label: "Both teams to score", pct: pct(g.btts), estimate: true } : null,
      g.o25 >= 0.58 ? { kind: "o25", label: "Over 2.5 goals", pct: pct(g.o25) } : null,
      g.o25 <= 0.4 ? { kind: "u25", label: "Under 2.5 goals", pct: pct(1 - g.o25) } : null,
      g.btts <= 0.4 ? { kind: "bttsNo", label: "Both teams to score: no", pct: pct(1 - g.btts), estimate: true } : null,
      g.o15 >= 0.72 ? { kind: "o15", label: "Over 1.5 goals", pct: pct(g.o15), estimate: true } : null,
    ];
    const contradicted = (k: PickKind) => {
      const bad = new Set(targets[k].map((t) => CONFLICT[t]).filter(Boolean));
      return facts.some((f) => f.weight >= 1.2 && f.tags.some((t) => bad.has(t)) && !f.tags.some((t) => targets[k].includes(t)));
    };
    // Agree with the likely score on the card (no "over 1.5" beside a predicted 1-0).
    const fits = (k: PickKind) => {
      if (!x.likely) return true;
      const [h, a] = x.likely, t = h + a;
      return k === "o15" ? t >= 2 : k === "o25" ? t >= 3 : k === "u25" ? t <= 2 : k === "btts" ? h > 0 && a > 0 : k === "bttsNo" ? h === 0 || a === 0 : true;
    };
    goals = options.find((o): o is Pick => !!o && fits(o.kind) && !contradicted(o.kind)) ?? null;
  }
  // Only a genuinely close result (win-or-draw under 60%) gives way to a goals call on its own.
  return [...(result.kind === "win" || result.pct >= 60 || !goals ? [result] : []), ...(goals ? [goals] : [])];
}

const targets: Record<PickKind, Tag[]> = { win: [], dc: [], o15: ["goals", "btts"], o25: ["goals", "btts"], u25: ["few", "nobtts"], btts: ["btts", "goals"], bttsNo: ["nobtts", "few"] };

export function myPrediction(x: MyPickInput): MyPrediction {
  const pick = seeded(x.id);
  const H = proseName(x.home.name), A = proseName(x.away.name);
  const games = (xs?: string[]) => (xs ?? []).map(parse).filter((g): g is Game => !!g);
  const facts: Fact[] = [
    ...h2hFacts(x, H, A, pick),
    ...teamFacts(games(x.recent?.home), H, "H", pick),
    ...teamFacts(games(x.recent?.away), A, "A", pick),
  ];
  const { position: ph } = x.home, { position: pa } = x.away;
  if (ph && pa && Math.abs(ph - pa) >= 8) {
    const top = ph < pa ? "H" : "A";
    facts.push({ text: `${top === "H" ? H : A} sit ${ordinal(Math.min(ph, pa))} in the table, ${top === "H" ? A : H} ${ordinal(Math.max(ph, pa))}.`, tags: [top], weight: 0.8 });
  }

  // Two scoring runs read better as one sentence.
  const runs = facts.filter((f) => f.streak);
  if (runs.length === 2) {
    const n = Math.min(runs[0].streak!.n, runs[1].streak!.n);
    facts.splice(facts.indexOf(runs[1]), 1);
    facts.splice(facts.indexOf(runs[0]), 1, { text: `${runs[0].streak!.team} and ${runs[1].streak!.team} have both scored in each of their last ${num(n)} games.`, tags: ["btts", "goals"], weight: 1.4 });
  }
  const picks = choosePicks(x, H, A, facts);
  const result = picks.find((p) => p.kind === "win" || p.kind === "dc");
  const goals = picks.find((p) => p.kind !== "win" && p.kind !== "dc");
  const favTag: "H" | "A" = x.pHome >= x.pAway ? "H" : "A";
  const resultTags: Tag[] = result ? (result.kind === "win" ? [favTag] : [favTag, "D"]) : [];
  const counterTag: Tag = favTag === "H" ? "A" : "H";
  const used = new Set<Fact>();
  const clash = new Set(goals ? targets[goals.kind].map((t) => CONFLICT[t]).filter(Boolean) : []);
  const best = (tags: Tag[], max: number) => facts.filter((f) => !used.has(f) && f.tags.some((t) => tags.includes(t)) && !f.tags.some((t) => clash.has(t)))
    .sort((a, b) => b.weight - a.weight).slice(0, max).forEach((f) => used.add(f));

  const reasons: string[] = [];
  if (result) best(resultTags, goals ? 2 : 3);
  if (goals) best(targets[goals.kind], result ? 2 : 3);
  for (const f of facts) if (used.has(f)) reasons.push(f.text); // keep a natural order: meetings, home side, away side
  // Thin history: say what the model's numbers are, plainly.
  if (result && (reasons.length < 2 || !facts.some((f) => used.has(f) && f.tags.some((t) => resultTags.includes(t))))) {
    const F = favTag === "H" ? H : A, pf = pct(favTag === "H" ? x.pHome : x.pAway);
    reasons.push(result.kind === "win" ? `The model makes ${F} clear favourites, at ${pf}% to win.` : `The model has ${F} at ${pf}% to win, with the draw at ${pct(x.pDraw)}%.`);
  }
  if (goals && x.goals && !facts.some((f) => used.has(f) && f.tags.some((t) => targets[goals.kind].includes(t)))) {
    reasons.push({
      o15: `The model expects at least two goals, putting that at ${goals.pct}%.`,
      o25: `The model gives three goals or more a ${goals.pct}% chance.`,
      btts: `The model expects both sides to find the net, at ${goals.pct}%.`,
      u25: `The model expects a tight game, with two goals or fewer at ${goals.pct}%.`,
      bttsNo: `The model expects at least one clean sheet, at ${goals.pct}%.`,
      win: "", dc: "",
    }[goals.kind]);
  }
  // One honest counterpoint, if there is a strong one (never one that undercuts the goals call).
  const counter = result && facts.filter((f) => !used.has(f) && f.tags.includes(counterTag) && f.weight >= 1 && !f.tags.some((t) => clash.has(t))).sort((a, b) => b.weight - a.weight)[0];
  if (counter && reasons.length < 4) reasons.push(`That said, ${/^(Both|The|Only|None|Just|At|There|[A-Z][a-z]+ of)\b/.test(counter.text) ? counter.text.charAt(0).toLowerCase() + counter.text.slice(1) : counter.text}`);
  if (!reasons.length) reasons.push(`There isn't much recent history between these two, so this one leans on the model's numbers.`);

  const phrase = (p: Pick) => p.kind === "win" || p.kind === "dc" ? p.label : p.kind === "bttsNo" ? "at least one side to keep a clean sheet" : p.label.charAt(0).toLowerCase() + p.label.slice(1);
  const call = picks.map(phrase).join(", and ");
  const lead = pick(["So my prediction is", "So I'm going with", "My prediction:"]);
  const text = `${reasons.join(" ")} ${lead} ${call}.`;
  return { reasons, picks, text };
}
