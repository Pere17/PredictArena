"use client";

import { useState } from "react";
import { Reveal } from "./ui/client";
import { ChartIcon, LayersIcon, SparkIcon, TargetIcon } from "./ui/Icons";
import { SampleTag, SectionHeading, TeamBadge } from "./ui/primitives";

const A = { name: "Arsenal", short: "ARS", color: "#DB0007", series: "var(--color-green)" };
const B = { name: "Chelsea", short: "CHE", color: "#034694", series: "var(--color-blue)" };

const Card = ({ children, className = "", title, sub }: { children: React.ReactNode; className?: string; title: string; sub: string }) => (
  <div className={`flex flex-col rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-line-strong sm:p-6 ${className}`}>
    <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
    <p className="mb-4 text-sm text-muted">{sub}</p>
    {children}
  </div>
);

const Legend = ({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) => (
  <ul className="flex flex-wrap gap-4 text-xs text-ink-2">
    {items.map((i) => (
      <li key={i.label} className="flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded" style={{ background: i.dashed ? `repeating-linear-gradient(90deg, ${i.color} 0 3px, transparent 3px 6px)` : i.color }} />{i.label}
      </li>
    ))}
  </ul>
);

/* ------------------------------ Radar ------------------------------ */
const AXES = ["Attack", "Defence", "Possession", "Pressing", "Set pieces", "Form"];
const RA = [86, 82, 74, 80, 88, 78];
const RB = [79, 72, 70, 76, 64, 70];
function Radar() {
  const [hover, setHover] = useState<number | null>(null);
  const cx = 150, cy = 140, R = 100;
  const pt = (i: number, v: number) => { const a = -Math.PI / 2 + (i / AXES.length) * Math.PI * 2; return [cx + Math.cos(a) * (R * v) / 100, cy + Math.sin(a) * (R * v) / 100]; };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).join(",")).join(" ");
  return (
    <Card title="Team comparison" sub={`${A.name} vs ${B.name} · season profile (0–100)`} className="lg:col-span-3 lg:row-span-2">
      <div className="flex items-center justify-between">
        <Legend items={[{ label: A.name, color: A.series }, { label: B.name, color: B.series }]} />
        <span className="flex -space-x-2"><TeamBadge short={A.short} color={A.color} size={28} /><TeamBadge short={B.short} color={B.color} size={28} /></span>
      </div>
      <div className="relative mx-auto mt-2 w-full max-w-[440px]">
        <svg viewBox="0 0 300 285" className="w-full" role="img" aria-label="Radar chart comparing six team attributes">
          {[25, 50, 75, 100].map((l) => <polygon key={l} points={poly(AXES.map(() => l))} fill="none" stroke="var(--color-line-strong)" strokeWidth="1" />)}
          {AXES.map((_, i) => { const [x, y] = pt(i, 100); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--color-line)" />; })}
          <polygon points={poly(RB)} fill="color-mix(in oklab, var(--color-blue) 18%, transparent)" stroke={B.series} strokeWidth="2" strokeLinejoin="round" />
          <polygon points={poly(RA)} fill="color-mix(in oklab, var(--color-green) 18%, transparent)" stroke={A.series} strokeWidth="2" strokeLinejoin="round" />
          {AXES.map((ax, i) => {
            const [x, y] = pt(i, 122);
            const [ax1, ay1] = pt(i, RA[i]); const [bx1, by1] = pt(i, RB[i]);
            return (
              <g key={ax} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="cursor-default">
                <circle cx={x} cy={y} r="22" fill="transparent" />
                <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fill={hover === i ? "var(--color-ink)" : "var(--color-muted)"} fontWeight={hover === i ? 600 : 400}>{ax}</text>
                <circle cx={bx1} cy={by1} r={hover === i ? 5 : 3.5} fill={B.series} stroke="var(--color-surface)" strokeWidth="2" />
                <circle cx={ax1} cy={ay1} r={hover === i ? 5 : 3.5} fill={A.series} stroke="var(--color-surface)" strokeWidth="2" />
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <div className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-lg border border-line bg-bg px-3 py-2 text-xs shadow-lg">
            <p className="mb-1 font-semibold text-ink">{AXES[hover]}</p>
            <p className="flex items-center gap-2 text-ink-2"><span className="h-2 w-2 rounded-full" style={{ background: A.series }} />{A.name} <b className="tnum ml-auto text-ink">{RA[hover]}</b></p>
            <p className="flex items-center gap-2 text-ink-2"><span className="h-2 w-2 rounded-full" style={{ background: B.series }} />{B.name} <b className="tnum ml-auto pl-3 text-ink">{RB[hover]}</b></p>
          </div>
        )}
      </div>
      <div className="sr-only"><table><caption>Team comparison</caption><thead><tr><th>Attribute</th><th>{A.name}</th><th>{B.name}</th></tr></thead><tbody>{AXES.map((a, i) => <tr key={a}><td>{a}</td><td>{RA[i]}</td><td>{RB[i]}</td></tr>)}</tbody></table></div>
    </Card>
  );
}

/* ------------------------------ Form trend ------------------------------ */
const XG_FOR = [1.4, 2.1, 1.8, 0.9, 2.4, 1.7, 2.6, 1.9, 2.2, 2.8];
const XG_AGN = [1.1, 0.8, 1.3, 1.6, 0.7, 1.0, 0.9, 1.2, 0.6, 0.8];
const OPP = ["BHA", "TOT", "NEW", "LIV", "EVE", "AVL", "WOL", "MCI", "BOU", "FUL"];
function FormTrend() {
  const [hi, setHi] = useState<number | null>(null);
  const W = 520, H = 200, pl = 32, pr = 12, pt = 12, pb = 26;
  const x = (i: number) => pl + (i * (W - pl - pr)) / 9;
  const y = (v: number) => pt + (1 - v / 3) * (H - pt - pb);
  const path = (d: number[]) => d.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
  return (
    <Card title="Form trend" sub={`${A.name} · expected goals, last 10 matches`} className="lg:col-span-3">
      <Legend items={[{ label: "xG for", color: "var(--color-green)" }, { label: "xG against", color: "var(--color-red)", dashed: true }]} />
      <div className="relative mt-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Line chart of expected goals for and against over the last 10 matches"
          onMouseLeave={() => setHi(null)}
          onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; setHi(Math.max(0, Math.min(9, Math.round(((px - pl) / (W - pl - pr)) * 9)))); }}>
          {[0, 1, 2, 3].map((v) => (
            <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="var(--color-line)" /><text x={pl - 8} y={y(v) + 4} textAnchor="end" fontSize="10" fill="var(--color-muted)" fontFamily="var(--font-mono)">{v.toFixed(1)}</text></g>
          ))}
          {OPP.map((o, i) => <text key={o + i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="9.5" fill="var(--color-muted)">{o}</text>)}
          {hi !== null && <line x1={x(hi)} x2={x(hi)} y1={pt} y2={H - pb} stroke="var(--color-line-strong)" />}
          <path d={path(XG_AGN)} fill="none" stroke="var(--color-red)" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
          <path d={`${path(XG_FOR)} L${x(9)},${y(0)} L${x(0)},${y(0)}Z`} fill="color-mix(in oklab, var(--color-green) 10%, transparent)" />
          <path d={path(XG_FOR)} fill="none" stroke="var(--color-green)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {XG_FOR.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={hi === i ? 5 : i === 9 ? 4 : 0} fill="var(--color-green)" stroke="var(--color-surface)" strokeWidth="2" />)}
          {hi !== null && <circle cx={x(hi)} cy={y(XG_AGN[hi])} r="5" fill="var(--color-red)" stroke="var(--color-surface)" strokeWidth="2" />}
          <text x={x(9) - 6} y={y(XG_FOR[9]) - 9} textAnchor="end" fontSize="10.5" fontWeight="600" fill="var(--color-ink)" fontFamily="var(--font-mono)">{XG_FOR[9].toFixed(1)}</text>
        </svg>
        {hi !== null && (
          <div className="pointer-events-none absolute top-0 rounded-lg border border-line bg-bg px-3 py-2 text-xs shadow-lg" style={{ left: `clamp(0px, calc(${(x(hi) / W) * 100}% - 60px), calc(100% - 130px))` }}>
            <p className="mb-1 font-semibold text-ink">vs {OPP[hi]}</p>
            <p className="text-ink-2">xG for <b className="tnum text-ink">{XG_FOR[hi].toFixed(1)}</b></p>
            <p className="text-ink-2">xG against <b className="tnum text-ink">{XG_AGN[hi].toFixed(1)}</b></p>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------ H2H timeline ------------------------------ */
const MEETINGS = [
  { yr: "Mar 23", s: "3–1", w: "A" }, { yr: "Oct 23", s: "2–2", w: "D" }, { yr: "Apr 24", s: "5–0", w: "A" }, { yr: "Nov 24", s: "1–1", w: "D" },
  { yr: "Mar 25", s: "1–0", w: "A" }, { yr: "Sep 25", s: "1–2", w: "B" }, { yr: "Feb 26", s: "2–1", w: "A" }, { yr: "Oct 26", s: "0–0", w: "D" },
];
function H2HTimeline() {
  const col = { A: A.series, B: B.series, D: "var(--color-draw)" } as const;
  const counts = { A: MEETINGS.filter((m) => m.w === "A").length, D: MEETINGS.filter((m) => m.w === "D").length, B: MEETINGS.filter((m) => m.w === "B").length };
  return (
    <Card title="Head-to-head history" sub="Last 8 league meetings, oldest to newest" className="lg:col-span-3">
      <div className="mb-5 flex items-center gap-4 text-sm">
        <span className="flex items-center gap-1.5 text-ink-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: col.A }} />{A.name} <b className="tnum text-ink">{counts.A}</b></span>
        <span className="flex items-center gap-1.5 text-ink-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: col.D }} />Draws <b className="tnum text-ink">{counts.D}</b></span>
        <span className="flex items-center gap-1.5 text-ink-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: col.B }} />{B.name} <b className="tnum text-ink">{counts.B}</b></span>
      </div>
      <div className="no-scrollbar overflow-x-auto">
        <ol className="relative flex min-w-[460px] justify-between px-2 pb-1 pt-8" aria-label="Head-to-head timeline">
          <span className="absolute inset-x-2 top-[52px] h-px bg-line-strong" aria-hidden />
          {MEETINGS.map((m, i) => (
            <li key={i} className="group relative flex flex-col items-center gap-2">
              <span className="tnum absolute -top-7 whitespace-nowrap rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink">{m.s}</span>
              <span className="relative z-10 grid h-6 w-6 place-items-center rounded-full ring-4 ring-surface transition-transform group-hover:scale-125" style={{ background: col[m.w as keyof typeof col] }} aria-label={`${m.yr}: ${m.s}, ${m.w === "D" ? "draw" : (m.w === "A" ? A.name : B.name) + " win"}`} />
              <span className="tnum text-[10.5px] text-muted">{m.yr}</span>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

/* ------------------------------ How it works ------------------------------ */
const STEPS = [
  { icon: <LayersIcon size={20} />, title: "Data", text: "Results, xG, line-ups, injuries, serve stats and strokes gained from 50+ competitions." },
  { icon: <SparkIcon size={20} />, title: "Model", text: "Sport-specific models trained only on matches that came before, so tests are honest." },
  { icon: <ChartIcon size={20} />, title: "Probability", text: "Every outcome gets a calibrated percentage: a 60% pick should land about 6 times in 10." },
  { icon: <TargetIcon size={20} />, title: "Prediction", text: "The most likely outcome, a confidence level and a plain-English reason, tracked publicly." },
];
function HowItWorks() {
  return (
    <Card title="How our model works" sub="Four steps from raw numbers to a prediction you can check" className="lg:col-span-6">
      <ol className="relative grid gap-4 md:grid-cols-4">
        <span className="absolute left-[10%] right-[10%] top-6 hidden h-px md:block" style={{ background: "linear-gradient(90deg, var(--color-green), var(--color-blue))", opacity: 0.5 }} aria-hidden />
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative rounded-xl border border-line bg-bg/40 p-4">
            <span className="relative z-10 mb-3 grid h-12 w-12 place-items-center rounded-xl border border-line-strong bg-surface text-green-ink">{s.icon}</span>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Step {i + 1}</p>
            <p className="font-display text-base font-semibold text-ink">{s.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{s.text}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function InsightCharts() {
  return (
    <section id="insights" aria-labelledby="ins-h" className="relative py-12 sm:py-20 lg:py-28">
      <div className="absolute inset-0 -z-10 grid-bg opacity-40 [mask-image:radial-gradient(60%_60%_at_50%_40%,black,transparent)]" aria-hidden />
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <Reveal><SectionHeading eyebrow="Featured insights" eyebrowColor="var(--color-blue-ink)" title={<span id="ins-h">Analytics with depth, not noise</span>} sub="The charts behind every prediction, readable in seconds." /></Reveal>
          <SampleTag>Illustrative examples</SampleTag>
        </div>
        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-6">
          <Radar />
          <FormTrend />
          <H2HTimeline />
          <HowItWorks />
        </div>
      </div>
    </section>
  );
}
