"use client";

import type { Competition } from "@/data/types";
import { CompLogo } from "../ui/primitives";
import { StarIcon } from "../ui/Icons";
import { Flag } from "../ui/Flag";

const COUNTRY: Record<string, string> = { ENG: "England", FRA: "France", NED: "Netherlands", ESP: "Spain", ITA: "Italy", GER: "Germany", USA: "USA", EUR: "International", ARG: "Argentina", TUR: "Türkiye" };

export interface LeagueItem { comp: Competition; count: number; }

interface Props { items: LeagueItem[]; favourites: Set<string>; onToggleFav: (id: string) => void; onJump: (id: string) => void; }

/** Sticky competition list on desktop, horizontal chip row on mobile. */
export function LeagueSidebar({ items, favourites, onToggleFav, onJump }: Props) {
  return (
    <>
      {/* Mobile / tablet chips */}
      <nav aria-label="Competitions" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:hidden">
        {items.map(({ comp, count }) => (
          <button key={comp.id} onClick={() => onJump(comp.id)} disabled={!count} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-1.5 pr-3 text-sm text-ink-2 disabled:opacity-40">
            <CompLogo short={comp.short} color={comp.color} size={22} logo={comp.logo} />
            {comp.name}
            <span className="tnum rounded-full bg-surface-2 px-1.5 text-[11px] text-muted">{count}</span>
          </button>
        ))}
      </nav>

      {/* Desktop sidebar */}
      <nav aria-label="Competitions" className="sticky top-[88px] hidden self-start rounded-2xl border border-line bg-surface p-2 lg:block">
        <p className="px-3 pb-2 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Competitions</p>
        <ul className="space-y-0.5">
          {items.map(({ comp, count }) => {
            const fav = favourites.has(comp.id);
            return (
              <li key={comp.id} className="group flex items-center rounded-xl hover:bg-surface-2">
                <button onClick={() => onJump(comp.id)} disabled={!count} className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left disabled:opacity-40">
                  <CompLogo short={comp.short} color={comp.color} size={28} logo={comp.logo} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{comp.name}</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-muted"><Flag code={comp.country} className="!h-2.5 !w-[15px]" />{COUNTRY[comp.country] ?? comp.country}</span>
                  </span>
                  <span className="tnum grid h-6 min-w-6 place-items-center rounded-full bg-surface-2 px-1.5 text-[11px] font-semibold text-ink-2 group-hover:bg-bg">{count}</span>
                </button>
                <button onClick={() => onToggleFav(comp.id)} aria-pressed={fav} aria-label={`${fav ? "Remove" : "Add"} ${comp.name} ${fav ? "from" : "to"} favourites`} className={`mr-1 grid h-8 w-8 place-items-center rounded-lg transition-colors ${fav ? "text-gold" : "text-muted/60 hover:text-gold"}`}>
                  <StarIcon size={15} filled={fav} />
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
