"use client";

import { useEffect, useRef } from "react";
import { dayStart } from "@/data/mock";
import { useHydrated } from "../ui/client";

const OFFSETS = [-3, -2, -1, 0, 1, 2, 3, 4];

export function DateSelector({ value, onChange, now }: { value: number; onChange: (d: number) => void; now: Date }) {
  const hydrated = useHydrated();
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('[data-today="true"]');
    if (el && row.current) row.current.scrollLeft = el.offsetLeft - row.current.clientWidth / 2 + el.clientWidth / 2;
  }, [hydrated]);

  return (
    <div ref={row} role="radiogroup" aria-label="Choose a date" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto scroll-smooth px-4 sm:mx-0 sm:px-0">
      {OFFSETS.map((o) => {
        const d = dayStart(o, now);
        const active = o === value;
        const top = o === 0 ? "Today" : o === -1 ? "Yesterday" : o === 1 ? "Tomorrow" : hydrated ? d.toLocaleDateString([], { weekday: "short" }) : "—";
        return (
          <button
            key={o}
            role="radio"
            aria-checked={active}
            data-today={o === 0}
            onClick={() => onChange(o)}
            className={`relative flex min-w-[76px] shrink-0 flex-col items-center rounded-xl border px-3 py-2 transition-all ${
              active ? "border-blue/50 bg-blue/15 text-ink" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
            }`}
          >
            <span className={`text-xs font-semibold ${o === 0 ? "text-green-ink" : ""}`}>{top}</span>
            <span className="tnum mt-0.5 text-[13px]">{hydrated ? d.toLocaleDateString([], { day: "numeric", month: "short" }) : "··"}</span>
            {o === 0 && <span className="absolute -top-1 right-2 h-2 w-2 rounded-full bg-green ring-2 ring-bg" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}
