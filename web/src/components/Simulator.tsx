"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Reveal } from "./ui/client";
import { PlaneIcon, RefreshIcon, TargetIcon } from "./ui/Icons";
import { SectionHeading } from "./ui/primitives";

/**
 * Aviator Simulator: a strictly educational probability tool (original design).
 * Same model as the Streamlit app (src/sim/aviator.py): each flight ends at
 *   multiplier = max(1, 0.96 / (1 - u)),  u ~ Uniform(0, 1)
 * so the chance a flight reaches a target is exactly 0.96 / target.
 * No betting, stakes, currency, cash-out or rewards of any kind.
 */
const HOUSE = 0.96;
const chance = (t: number) => Math.min(1, HOUSE / t);
const fmtPct = (p: number) => { const v = Math.round(p * 1000) / 10; return `${Number.isInteger(v) ? v : v.toFixed(1)}%`; };
const TARGETS = [1.1, 1.25, 1.5, 2, 3, 5, 10];
const TABLE = [1.5, 2, 5, 10];

/** Fair random flight end points (crypto RNG). */
function drawEnds(n: number): number[] {
  const buf = new Uint32Array(n);
  crypto.getRandomValues(buf);
  return Array.from(buf, (x) => Math.max(1, HOUSE / (1 - x / 4294967296)));
}

interface Flight { end: number; target: number; reached: boolean }
interface Live { id: number; end: number; target: number; autoLand: boolean }

/* ------------------------------ chart geometry ------------------------------ */
const W = 640, H = 320, PL = 52, PB = 30, PT = 16, PR = 16;
const MAX_M = 10, FULL_S = 6, MAX_FLIGHT_S = 7.5;
const RATE = Math.log(MAX_M) / FULL_S;
const ax = (s: number) => PL + (Math.min(s, FULL_S) / FULL_S) * (W - PL - PR);
const ay = (m: number) => PT + (1 - Math.log(Math.min(m, MAX_M)) / Math.log(MAX_M)) * (H - PT - PB);

/* ------------------------------ FlightCanvas ------------------------------ */
function FlightCanvas({ target, live, onDone }: { target: number; live: Live | null; onDone: (id: number) => void }) {
  const path = useRef<SVGPathElement>(null);
  const area = useRef<SVGPathElement>(null);
  const plane = useRef<SVGGElement>(null);
  const endDot = useRef<SVGCircleElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const phase = useRef<HTMLSpanElement>(null);
  const targetRef = useRef(target);
  const doneRef = useRef(onDone);
  useEffect(() => { targetRef.current = target; doneRef.current = onDone; });

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;

    const render = (s: number, shown: number, ended: boolean, label: string) => {
      const sEnd = Math.min(s, FULL_S);
      const steps = Math.max(2, Math.round(sEnd * 30));
      let d = "";
      for (let i = 0; i <= steps; i++) { const ss = (i / steps) * sEnd; d += `${i ? "L" : "M"}${ax(ss).toFixed(1)},${ay(Math.exp(RATE * ss)).toFixed(1)}`; }
      path.current?.setAttribute("d", d);
      area.current?.setAttribute("d", `${d} L${ax(sEnd)},${ay(1)} L${ax(0)},${ay(1)}Z`);
      const m = Math.exp(RATE * sEnd);
      const angle = (Math.atan2(ay(m) - ay(Math.exp(RATE * Math.max(0, sEnd - 0.05))), ax(sEnd) - ax(sEnd - 0.05)) * 180) / Math.PI;
      plane.current?.setAttribute("transform", `translate(${ax(sEnd)},${ay(m)}) rotate(${angle})`);
      plane.current?.setAttribute("opacity", ended ? "0.35" : "1");
      endDot.current?.setAttribute("cx", String(ax(sEnd)));
      endDot.current?.setAttribute("cy", String(ay(m)));
      endDot.current?.setAttribute("opacity", ended ? "1" : "0");
      if (readout.current) readout.current.textContent = `${shown.toFixed(2)}x`;
      if (phase.current) phase.current.textContent = label;
    };
    const lenFor = (m: number) => Math.log(m) / RATE;

    /* ---- a user flight ---- */
    if (live) {
      const landed = live.autoLand && live.end >= live.target;
      const stopAt = landed ? live.target : live.end;
      const natural = lenFor(stopAt);
      const len = Math.min(natural, MAX_FLIGHT_S);
      const finish = () => {
        render(natural, stopAt, true, landed ? `Auto-landed at target ${live.target}x` : `Flight ended · target ${stopAt >= live.target ? "reached" : "missed"}`);
        doneRef.current(live.id);
      };
      if (reduced || len <= 0) { finish(); return; }
      const start = performance.now();
      const tick = (now: number) => {
        const el = (now - start) / 1000;
        if (el >= len) { finish(); return; }
        // very long flights are sped up so a round never takes more than ~7.5 s
        const s = (el / len) * natural;
        const m = Math.exp(RATE * s);
        render(s, m, false, m >= live.target ? "Target reached" : "Climbing");
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }

    /* ---- idle demo loop until the first launch ---- */
    let seed = 20261205;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 4; i++) rand();
    let end = 2.4, start = performance.now();
    if (reduced) { render(lenFor(end), end, true, "Preview flight"); return; }
    const tick = (now: number) => {
      const el = (now - start) / 1000;
      const len = Math.min(lenFor(end), MAX_FLIGHT_S);
      if (el < len) { const m = Math.exp(RATE * el); render(el, m, false, `Demo · ${m >= targetRef.current ? "target reached" : "climbing"}`); }
      else if (el < len + 1.6) render(lenFor(end), end, true, "Preview · flight ended");
      else { start = now; end = Math.max(1, HOUSE / (1 - rand())); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [live]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-[linear-gradient(180deg,color-mix(in_oklab,var(--color-blue)_10%,var(--color-bg)),var(--color-bg))]">
      <div className="absolute left-12 top-2 z-10 rounded-lg border border-line bg-bg/80 px-2 py-1 backdrop-blur sm:left-16 sm:top-4 sm:rounded-xl sm:px-3 sm:py-2">
        <p className="hidden text-[11px] uppercase tracking-wider text-muted sm:block">Multiplier</p>
        <p className="font-display text-base font-bold text-ink sm:text-2xl"><span ref={readout} className="tnum">1.00x</span></p>
        <p className="text-[11px] font-medium text-blue-ink"><span ref={phase}>Ready</span></p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Aircraft climbing along a multiplier curve until its flight ends at a random point">
        <defs>
          <linearGradient id="fp-line" x1="0" x2="1"><stop offset="0" stopColor="var(--color-blue)" /><stop offset="1" stopColor="var(--color-green)" /></linearGradient>
          <linearGradient id="fp-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--color-blue)" stopOpacity=".28" /><stop offset="1" stopColor="var(--color-blue)" stopOpacity="0" /></linearGradient>
        </defs>
        {[1, 1.5, 2, 3, 5, 10].map((m) => (
          <g key={m}><line x1={PL} x2={W - PR} y1={ay(m)} y2={ay(m)} stroke="var(--color-line)" /><text x={PL - 8} y={ay(m) + 4} textAnchor="end" fontSize="10" fill="var(--color-muted)" fontFamily="var(--font-mono)">{m}x</text></g>
        ))}
        {Array.from({ length: 7 }, (_, i) => <line key={i} x1={ax(i)} x2={ax(i)} y1={PT} y2={H - PB} stroke="var(--color-line)" strokeOpacity=".6" />)}
        <text x={W - PR} y={H - 10} textAnchor="end" fontSize="10" fill="var(--color-muted)">Flight time →</text>
        <line x1={PL} x2={W - PR} y1={ay(target)} y2={ay(target)} stroke="var(--color-gold)" strokeWidth="1.5" strokeDasharray="6 5" />
        <text x={W - PR - 4} y={ay(target) - 6} textAnchor="end" fontSize="10.5" fontWeight="600" fill="var(--color-gold-ink)">Target {target}x · {fmtPct(chance(target))} chance</text>
        <path ref={area} fill="url(#fp-area)" />
        <path ref={path} fill="none" stroke="url(#fp-line)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle ref={endDot} r="5" fill="var(--color-red)" stroke="var(--color-surface)" strokeWidth="2" opacity="0" />
        <g ref={plane}>
          <circle r="14" fill="var(--color-green)" opacity=".15" />
          <g transform="translate(-12,-12) rotate(45 12 12)"><PlaneIcon size={24} className="text-ink" fill="var(--color-surface)" /></g>
        </g>
      </svg>
    </div>
  );
}

/* ------------------------------ charts ------------------------------ */
function HistoryChart({ flights, target }: { flights: Flight[]; target: number }) {
  const [hi, setHi] = useState<number | null>(null);
  const recent = flights.slice(-40);
  const offset = flights.length - recent.length;
  const h = (m: number) => Math.max(3, (Math.log(Math.min(m, MAX_M)) / Math.log(MAX_M)) * 100);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-ink">Where each flight ended{flights.length > 40 && <span className="font-normal text-muted"> · last 40</span>}</span>
        <span className="flex items-center gap-3 text-muted">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-green" />Hit</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-draw" />Miss</span>
        </span>
      </div>
      <div className="relative flex h-28 items-end gap-[2px]" onMouseLeave={() => setHi(null)}>
        <span className="pointer-events-none absolute inset-x-0 border-t border-dashed border-gold/70" style={{ bottom: `${h(target)}%` }} aria-hidden />
        {recent.length === 0 && <p className="absolute inset-0 grid place-items-center text-xs text-muted">No flights yet. Launch one or run a batch.</p>}
        {recent.map((f, i) => (
          <span key={offset + i} onMouseEnter={() => setHi(i)} className="relative flex h-full max-w-6 flex-1 items-end">
            <span className={`w-full rounded-t-[4px] transition-opacity ${f.reached ? "bg-green" : "bg-draw"}`} style={{ height: `${h(f.end)}%`, opacity: hi === null || hi === i ? 1 : 0.5 }} />
            {hi === i && <span className="tnum absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-bg px-2 py-1 text-[11px] text-ink shadow">#{offset + i + 1}: ended {f.end >= 100 ? f.end.toFixed(0) : f.end.toFixed(2)}x · target {f.target}x</span>}
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-muted">Log scale, capped at 10x. Dashed line: current target.</p>
    </div>
  );
}

/** Running hit rate converging on the exact chance: the law of large numbers. */
function ConvergenceChart({ flights }: { flights: Flight[] }) {
  const [hi, setHi] = useState<number | null>(null);
  const cw = 320, ch = 120, pl = 30, pb = 18, pt = 8, pr = 8;
  const pts = useMemo(() => {
    const n = flights.length;
    if (n < 2) return [];
    const step = Math.max(1, Math.floor(n / 160));
    const out: { i: number; actual: number; expected: number }[] = [];
    let hits = 0, exp = 0;
    flights.forEach((f, i) => {
      hits += f.reached ? 1 : 0; exp += chance(f.target);
      if ((i + 1) % step === 0 || i === n - 1) out.push({ i: i + 1, actual: hits / (i + 1), expected: exp / (i + 1) });
    });
    return out;
  }, [flights]);
  const n = flights.length;
  const x = (i: number) => pl + ((i - 1) / Math.max(1, n - 1)) * (cw - pl - pr);
  const y = (p: number) => pt + (1 - p) * (ch - pt - pb);
  const line = (k: "actual" | "expected") => pts.map((p, j) => `${j ? "L" : "M"}${x(p.i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");
  const hp = hi !== null ? pts[hi] : null;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-ink">Hit rate over time</span>
        <span className="flex items-center gap-3 text-muted">
          <span className="flex items-center gap-1"><span className="h-0.5 w-3.5 rounded bg-green" />Your flights</span>
          <span className="flex items-center gap-1"><span className="h-0.5 w-3.5 rounded" style={{ background: "repeating-linear-gradient(90deg,var(--color-gold) 0 3px,transparent 3px 6px)" }} />Exact chance</span>
        </span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${cw} ${ch}`} className="w-full" role="img" aria-label="Running hit rate compared with the exact chance"
          onMouseLeave={() => setHi(null)}
          onMouseMove={(e) => { if (!pts.length) return; const r = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * cw; let best = 0; pts.forEach((p, j) => { if (Math.abs(x(p.i) - px) < Math.abs(x(pts[best].i) - px)) best = j; }); setHi(best); }}>
          {[0, 0.5, 1].map((p) => <g key={p}><line x1={pl} x2={cw - pr} y1={y(p)} y2={y(p)} stroke="var(--color-line)" /><text x={pl - 5} y={y(p) + 3} textAnchor="end" fontSize="8.5" fill="var(--color-muted)" fontFamily="var(--font-mono)">{p * 100}%</text></g>)}
          {pts.length > 0 ? (
            <>
              <path d={line("expected")} fill="none" stroke="var(--color-gold)" strokeWidth="1.5" strokeDasharray="4 3" />
              <path d={line("actual")} fill="none" stroke="var(--color-green)" strokeWidth="2" strokeLinejoin="round" />
              {hp && <><line x1={x(hp.i)} x2={x(hp.i)} y1={pt} y2={ch - pb} stroke="var(--color-line-strong)" /><circle cx={x(hp.i)} cy={y(hp.actual)} r="3.5" fill="var(--color-green)" stroke="var(--color-surface)" strokeWidth="1.5" /></>}
              <text x={cw - pr} y={ch - 4} textAnchor="end" fontSize="8.5" fill="var(--color-muted)" fontFamily="var(--font-mono)">{n.toLocaleString()} flights</text>
            </>
          ) : <text x={cw / 2} y={ch / 2} textAnchor="middle" fontSize="10" fill="var(--color-muted)">Run a few flights to see the line settle</text>}
        </svg>
        {hp && (
          <div className="pointer-events-none absolute top-0 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[11px] shadow-lg" style={{ left: `clamp(0px, calc(${(x(hp.i) / cw) * 100}% - 60px), calc(100% - 130px))` }}>
            <p className="font-semibold text-ink">After {hp.i.toLocaleString()} flights</p>
            <p className="text-ink-2">Your hit rate <b className="tnum text-ink">{fmtPct(hp.actual)}</b></p>
            <p className="text-ink-2">Exact chance <b className="tnum text-ink">{fmtPct(hp.expected)}</b></p>
          </div>
        )}
      </div>
      {n >= 30 && <p className="mt-1 text-[11px] text-muted">The more flights you run, the closer your rate gets to the exact chance. It never &ldquo;learns&rdquo; or drifts in your favour.</p>}
    </div>
  );
}

function ChanceTable({ target }: { target: number }) {
  const rows = TABLE.includes(target) ? TABLE : [...TABLE, target].sort((a, b) => a - b);
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <h3 className="font-display text-base font-semibold text-ink">Higher target, lower chance</h3>
      <p className="mb-4 text-xs text-muted">Exact chance a flight reaches each target: 0.96 ÷ target</p>
      <ul className="space-y-2.5">
        {rows.map((t) => {
          const p = chance(t), active = t === target;
          return (
            <li key={t} className={`grid grid-cols-[52px_minmax(0,1fr)_56px] items-center gap-3 rounded-lg px-2 py-1 ${active ? "bg-gold/[0.08] ring-1 ring-gold/40" : ""}`}>
              <span className={`tnum text-sm font-semibold ${active ? "text-gold-ink" : "text-ink"}`}>{t}x</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${p * 100}%`, background: active ? "var(--color-gold)" : "var(--color-blue)" }} /></span>
              <span className="tnum text-right text-sm font-semibold text-ink">{fmtPct(p)}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs leading-relaxed text-muted">Multiply any target by its chance and you always get <b className="tnum text-ink-2">0.96</b>. Picking a higher or lower target changes how often you reach it, never the long-run average.</p>
    </div>
  );
}

const longestMiss = (fl: Flight[]) => { let best = 0, cur = 0; for (const f of fl) { cur = f.reached ? 0 : cur + 1; best = Math.max(best, cur); } return best; };

/* ------------------------------ Simulator ------------------------------ */
export function Simulator() {
  const [ti, setTi] = useState(2); // 1.5x
  const target = TARGETS[ti];
  const [autoLand, setAutoLand] = useState(true);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [live, setLive] = useState<Live | null>(null);
  const [flying, setFlying] = useState(false);
  const [note, setNote] = useState("");
  const idRef = useRef(0);

  const launch = () => {
    if (flying) return;
    idRef.current += 1;
    setLive({ id: idRef.current, end: drawEnds(1)[0], target, autoLand });
    setFlying(true);
    setNote("");
  };
  const onDone = (id: number) => {
    if (!live || id !== live.id || !flying) return;
    const reached = live.end >= live.target;
    setFlights((fl) => [...fl, { end: live.end, target: live.target, reached }]);
    setFlying(false);
    setNote(reached ? `Hit: the flight passed ${live.target}x.` : `Miss: the flight ended at ${live.end.toFixed(2)}x, before ${live.target}x.`);
  };
  const runBatch = (k: number) => {
    const ends = drawEnds(k);
    const hits = ends.filter((e) => e >= target).length;
    setFlights((fl) => [...fl, ...ends.map((end) => ({ end, target, reached: end >= target }))].slice(-5000));
    setNote(`Ran ${k.toLocaleString()} flights at ${target}x: ${hits.toLocaleString()} reached it (${fmtPct(hits / k)}). Exact chance: ${fmtPct(chance(target))}.`);
  };
  const reset = () => { setFlights([]); setNote(""); };

  const n = flights.length;
  const hits = flights.filter((f) => f.reached).length;
  const expected = n ? flights.reduce((s, f) => s + chance(f.target), 0) / n : chance(target);
  const median = useMemo(() => {
    if (!flights.length) return 0;
    const s = flights.map((f) => f.end).sort((a, b) => a - b), m = s.length;
    return m % 2 ? s[(m - 1) / 2] : (s[m / 2 - 1] + s[m / 2]) / 2;
  }, [flights]);
  const stats = [
    { label: "Flights", value: n.toLocaleString() },
    { label: "Hit rate", value: n ? fmtPct(hits / n) : "—", sub: `exact ${fmtPct(expected)}` },
    { label: "Median end", value: n ? `${median.toFixed(2)}x` : "—" },
    { label: "Longest miss run", value: n ? String(longestMiss(flights)) : "—" },
  ];

  return (
    <section id="simulator" aria-labelledby="sim-h" className="relative overflow-hidden py-12 sm:py-20 lg:py-28">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_70%_30%,color-mix(in_oklab,var(--color-blue)_14%,transparent),transparent)]" aria-hidden />
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <Reveal><SectionHeading eyebrow="Educational simulator" eyebrowColor="var(--color-blue-ink)" title={<span id="sim-h">Aviator Simulator</span>} sub="Set a target multiplier and launch practice flights that end at random points. See for yourself why a higher target always means a lower chance, and why no pattern can predict the next flight." /></Reveal>
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 md:self-auto"><span className="h-1.5 w-1.5 rounded-full bg-green" />Strictly educational · no stakes, currency or rewards</span>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <FlightCanvas target={target} live={live} onDone={onDone} />
            <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
              <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
                <button onClick={launch} disabled={flying} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-sm font-bold text-white transition-transform enabled:hover:-translate-y-0.5 disabled:opacity-60">
                  <PlaneIcon size={16} /> {flying ? "In flight…" : "Launch"}
                </button>
                <label className="flex items-center gap-3 text-sm">
                  <span className="flex shrink-0 items-center gap-1.5 text-muted"><TargetIcon size={15} />Target</span>
                  <input type="range" min={0} max={TARGETS.length - 1} step={1} value={ti} disabled={flying} onChange={(e) => setTi(+e.target.value)} className="w-full accent-[var(--color-gold)]" aria-label="Target multiplier" aria-valuetext={`${target}x, ${fmtPct(chance(target))} chance`} />
                  <span className="tnum w-12 shrink-0 text-right font-semibold text-ink">{target}x</span>
                </label>
                <span className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-gold/40 bg-gold/[0.07] px-4 text-sm text-ink-2">Chance <b className="tnum text-gold-ink">{fmtPct(chance(target))}</b></span>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <span className="mr-auto inline-flex items-center gap-2.5 text-sm text-ink-2">
                  <button role="switch" aria-checked={autoLand} aria-label="Auto-land at target" onClick={() => setAutoLand((a) => !a)} disabled={flying} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${autoLand ? "bg-green" : "bg-line-strong"}`}>
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${autoLand ? "translate-x-[22px]" : "translate-x-0.5"}`} />
                  </button>
                  Auto-land at target
                </span>
                <span className="text-xs text-muted">Run instantly:</span>
                {[10, 100, 1000].map((k) => (
                  <button key={k} onClick={() => runBatch(k)} disabled={flying} className="tnum h-9 rounded-lg border border-line px-3 text-xs font-semibold text-ink-2 hover:border-line-strong hover:text-ink disabled:opacity-50">{k.toLocaleString()}</button>
                ))}
                <button onClick={reset} disabled={flying || !n} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-muted hover:text-ink disabled:opacity-40"><RefreshIcon size={14} />Reset</button>
              </div>
              <p role="status" className="min-h-4 text-[11px] text-muted">{note || (autoLand ? "Auto-land on: a flight that reaches your target lands there and counts as a hit." : "Auto-land off: each flight runs to its natural end and counts as a hit if it passed your target.")}</p>
            </div>
          </div>

          <div className="space-y-5">
            <ChanceTable target={target} />
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-ink">Performance dashboard</h3>
                <span className="text-[11px] text-muted">This session</span>
              </div>
              <dl className="mb-5 grid grid-cols-2 gap-2">
                {stats.map((s) => (
                  <div key={s.label} className="rounded-xl bg-bg/50 p-3">
                    <dt className="text-[11px] text-muted">{s.label}</dt>
                    <dd className="tnum mt-1 text-lg font-bold text-ink">{s.value}</dd>
                    {s.sub && <dd className="tnum text-[10.5px] text-gold-ink">{s.sub}</dd>}
                  </div>
                ))}
              </dl>
              <HistoryChart flights={flights} target={target} />
              <div className="mt-5"><ConvergenceChart flights={flights} /></div>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h3 className="font-display text-base font-semibold text-ink">Understanding probability</h3>
          <dl className="mt-3 grid gap-5 text-sm md:grid-cols-3">
            <div><dt className="font-semibold text-ink">Randomness</dt><dd className="mt-1 text-muted">Each flight&apos;s end point is drawn at random. Short runs look streaky; the real chances only show over hundreds of flights. Try running 1,000.</dd></div>
            <div><dt className="font-semibold text-ink">Expected value</dt><dd className="mt-1 text-muted">Target × chance is 0.96 for every target: 1.5 × 64% = 0.96, 2 × 48% = 0.96, 10 × 9.6% = 0.96. No target choice beats another in the long run.</dd></div>
            <div><dt className="font-semibold text-ink">Independence</dt><dd className="mt-1 text-muted">Every flight is independent. A long miss run does not make a hit &ldquo;due&rdquo;: past flights cannot predict the next, and any app claiming to do so is wrong.</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}
