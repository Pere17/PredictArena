"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { LockIcon } from "./Icons";

const noop = () => () => {};
/** true only after hydration: used for anything that depends on the user's clock or timezone. */
export function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia("(prefers-reduced-motion: reduce)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

export function useInView<T extends Element>(opts: IntersectionObserverInit = { threshold: 0.2 }) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, opts);
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [ref, inView] as const;
}

export function Reveal({ children, className = "", delay = 0, as: Tag = "div" }: { children: ReactNode; className?: string; delay?: number; as?: "div" | "li" | "article" }) {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
  return (
    <Tag ref={ref as never} className={`reveal ${inView ? "is-in" : ""} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </Tag>
  );
}

export function CountUp({ to, suffix = "", prefix = "", duration = 1400, decimals = 0 }: { to: number; suffix?: string; prefix?: string; duration?: number; decimals?: number }) {
  const [ref, inView] = useInView<HTMLSpanElement>({ threshold: 0.5 });
  const [val, setVal] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!inView) return;
    if (reduced) { requestAnimationFrame(() => setVal(to)); return; }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      setVal(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, to, duration, reduced]);
  return <span ref={ref} className="tnum">{prefix}{val.toFixed(decimals)}{suffix}</span>;
}

/** Kick-off time in the viewer's timezone. Renders a skeleton until hydrated. */
export function LocalTime({ iso, withDay = false }: { iso: string; withDay?: boolean }) {
  const hydrated = useHydrated();
  if (!hydrated) return <span className="skeleton inline-block h-3.5 w-10 rounded" />;
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return <time dateTime={iso} className="tnum">{withDay ? `${d.toLocaleDateString([], { weekday: "short" })} ` : ""}{time}</time>;
}

/** Accessible tab list with arrow-key navigation (WAI-ARIA tabs pattern). */
export function Tabs<T extends string>({
  tabs, value, onChange, label, size = "md", locked = [], idPrefix,
}: {
  tabs: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string;
  size?: "sm" | "md"; locked?: T[]; idPrefix: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    let n = -1;
    if (e.key === "ArrowRight") n = (i + 1) % tabs.length;
    if (e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
    if (e.key === "Home") n = 0;
    if (e.key === "End") n = tabs.length - 1;
    if (n >= 0) { e.preventDefault(); refs.current[n]?.focus(); onChange(tabs[n].id); }
  };
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar flex gap-1 overflow-x-auto">
      {tabs.map((t, i) => {
        const active = t.id === value;
        const isLocked = locked.includes(t.id);
        return (
          <button
            key={t.id}
            ref={(el) => { refs.current[i] = el; }}
            role="tab"
            id={`${idPrefix}-tab-${t.id}`}
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg font-medium transition-colors ${size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm"} ${
              active ? "bg-blue/15 text-blue-ink ring-1 ring-blue/30" : "text-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {isLocked && <LockIcon size={12} />}
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
