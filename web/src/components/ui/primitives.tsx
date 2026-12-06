import type { Confidence, FormResult, SportId, Status } from "@/data/types";
import { CheckIcon, XIcon, SportGlyph } from "./Icons";
import { Crest } from "./Crest";

export const SPORT_VAR: Record<SportId, string> = {
  football: "var(--color-football)",
  basketball: "var(--color-basketball)",
  tennis: "var(--color-tennis)",
  golf: "var(--color-golf)",
};

/** Placeholder crest: a shield monogram in the club colour (no real club artwork). */
export function TeamBadge({ short, color, size = 36, logo }: { short: string; color: string; size?: number; logo?: string }) {
  if (logo) return <Crest src={logo} size={size} fallback={<TeamBadge short={short} color={color} size={size} />} />;
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 40 44" className="absolute inset-0 h-full w-full">
        <path d="M20 1.5 37 7v13.5C37 31 29.6 39 20 42.5 10.4 39 3 31 3 20.5V7L20 1.5Z" fill={color} stroke="rgba(255,255,255,.22)" strokeWidth="1.5" />
        <path d="M20 1.5 37 7v13.5C37 31 29.6 39 20 42.5Z" fill="rgba(255,255,255,.08)" />
      </svg>
      <span className="relative font-display font-bold tracking-tight text-white" style={{ fontSize: size * (short.length > 3 ? 0.22 : 0.27) }}>{short}</span>
    </span>
  );
}

/** Player avatar placeholder for individual sports. */
export function PlayerAvatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-slate-500 to-slate-700 font-display font-semibold text-white ring-2 ring-line-strong" style={{ width: size, height: size, fontSize: size * 0.34 }} aria-hidden>
      {initials}
    </span>
  );
}

export function CompLogo({ short, color, size = 28, logo }: { short: string; color: string; size?: number; logo?: string }) {
  if (logo) return <Crest src={logo} size={size} rounded fallback={<CompLogo short={short} color={color} size={size} />} />;
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-lg font-display font-bold text-white" style={{ width: size, height: size, background: `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 55%, black))`, fontSize: size * (short.length > 3 ? 0.26 : 0.34) }} aria-hidden>
      {short}
    </span>
  );
}

export function FormDots({ form, label }: { form: FormResult[]; label?: string }) {
  const color = { W: "bg-green", D: "bg-draw", L: "bg-red" } as const;
  const word = { W: "win", D: "draw", L: "loss" } as const;
  return (
    <span className="inline-flex items-center gap-1" role="img" aria-label={`${label ? label + " " : ""}last 5: ${form.map((f) => word[f]).join(", ")}`}>
      {form.map((f, i) => (
        <span key={i} className={`grid h-3.5 w-3.5 place-items-center rounded-full text-[8px] font-bold leading-none text-black/70 ${color[f]}`}>{f}</span>
      ))}
    </span>
  );
}

export function ConfidenceMeter({ level, pct, compact = false }: { level: Confidence; pct: number; compact?: boolean }) {
  const filled = level === "High" ? 3 : level === "Medium" ? 2 : 1;
  const tone = level === "High" ? "bg-green" : level === "Medium" ? "bg-blue" : "bg-draw";
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`${level} confidence, ${pct} percent`}>
      <span className="flex items-end gap-[3px]" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className={`w-1.5 rounded-sm ${i < filled ? tone : "bg-line-strong"}`} style={{ height: 6 + i * 4 }} />
        ))}
      </span>
      {!compact && <span className="text-[11px] font-medium text-muted"><span className="text-ink-2">{level}</span> · <span className="tnum">{pct}%</span></span>}
    </span>
  );
}

export function StatusBadge({ status, minute, result, correct }: { status: Status; minute?: string; result?: [number, number]; correct?: boolean }) {
  if (status === "live")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red/12 px-2 py-0.5 text-[11px] font-semibold text-red ring-1 ring-red/30">
        <span className="h-1.5 w-1.5 animate-pulse-live rounded-full bg-red" />LIVE{minute && <span className="tnum font-medium">{minute}</span>}
      </span>
    );
  if (status === "finished")
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-muted ring-1 ring-line">FT{result && <span className="tnum ml-1 text-ink">{result[0]}–{result[1]}</span>}</span>
        {correct !== undefined && (
          <span className={`grid h-5 w-5 place-items-center rounded-full ${correct ? "bg-green/15 text-green-ink" : "bg-red/15 text-red"}`} aria-label={correct ? "Prediction correct" : "Prediction missed"}>
            {correct ? <CheckIcon size={12} /> : <XIcon size={12} />}
          </span>
        )}
      </span>
    );
  if (status === "postponed")
    return <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-line">{minute ?? "Postponed"}</span>;
  return <span className="rounded-full bg-blue/10 px-2 py-0.5 text-[11px] font-semibold text-blue-ink ring-1 ring-blue/25">Upcoming</span>;
}

export function SampleTag({ children = "Illustrative sample data" }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-line-strong px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted">
      <span className="h-1.5 w-1.5 rounded-full bg-gold" />{children}
    </span>
  );
}

export function Eyebrow({ children, color = "var(--color-green-ink)" }: { children: React.ReactNode; color?: string }) {
  return <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em]" style={{ color }}>{children}</p>;
}

export function SectionHeading({ eyebrow, title, sub, center = false, eyebrowColor }: { eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; center?: boolean; eyebrowColor?: string }) {
  return (
    <div className={`max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      <Eyebrow color={eyebrowColor}>{eyebrow}</Eyebrow>
      <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-[44px] lg:leading-[1.1]">{title}</h2>
      {sub && <p className="mt-4 text-base leading-relaxed text-muted sm:text-lg">{sub}</p>}
    </div>
  );
}

export function SportChip({ sport, size = 36 }: { sport: SportId; size?: number }) {
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-xl" style={{ width: size, height: size, color: SPORT_VAR[sport], background: `color-mix(in oklab, ${SPORT_VAR[sport]} 16%, transparent)` }}>
      <SportGlyph sport={sport} size={size * 0.56} />
    </span>
  );
}

export function Bar({ pct, color = "var(--color-blue)", label }: { pct: number; color?: string; label?: string }) {
  return (
    <span className="block h-2 w-full overflow-hidden rounded-full bg-line" role="img" aria-label={label ? `${label} ${pct}%` : `${pct}%`}>
      <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(2, pct)}%`, background: color }} />
    </span>
  );
}
