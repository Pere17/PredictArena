"use client";

import { useState } from "react";
import type { PublicFeed, RawNewsItem } from "@/data/feed-types";
import { NBA_CODES } from "@/data/live";
import { SPORT_VAR } from "../ui/primitives";
import { SportGlyph } from "../ui/Icons";
import { Crest } from "../ui/Crest";

export const SPORT_LABEL: Record<RawNewsItem["sport"], string> = { football: "Football", basketball: "Basketball", tennis: "Tennis", golf: "Golf" };

/** "5 min ago", "3 hr ago", "2 days ago". */
export function timeAgo(iso: string, now: Date) {
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

export interface TeamTag { key: string; label: string; logo?: string }

/** Display name and crest for every team key the news can mention. */
export function teamDirectory(feed: PublicFeed | null): Map<string, TeamTag> {
  const dir = new Map<string, TeamTag>();
  if (!feed) return dir;
  for (const f of feed.football.fixtures) {
    for (const [name, key] of [[f.home, f.homeKey], [f.away, f.awayKey]] as const) {
      if (!dir.has(key)) dir.set(key, { key, label: name, logo: feed.logos?.football[key] });
    }
  }
  for (const [name, logo] of Object.entries(feed.logos?.nba ?? {})) dir.set(name, { key: name, label: NBA_CODES[name] ?? name, logo });
  for (const r of feed.nba.standings) if (!dir.has(r.team)) dir.set(r.team, { key: r.team, label: NBA_CODES[r.team] ?? r.team });
  return dir;
}

/** The publisher's photo, loaded from their server; a sport-coloured emblem if there is none. */
export function NewsImage({ n, className = "", glyph = 56 }: { n: RawNewsItem; className?: string; glyph?: number }) {
  const [failed, setFailed] = useState(false);
  const color = SPORT_VAR[n.sport];
  return (
    <span className={`relative block overflow-hidden bg-surface-2 ${className}`} aria-hidden>
      {n.image && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- shown straight from the publisher's image server
        <img src={n.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
      ) : (
        <span className="grid h-full w-full place-items-center" style={{ background: `radial-gradient(120% 120% at 100% 100%, color-mix(in oklab, ${color} 22%, transparent), transparent 70%)`, color }}>
          <SportGlyph sport={n.sport} size={glyph} className="opacity-40" />
        </span>
      )}
    </span>
  );
}

export function SportChip({ sport, onImage = false }: { sport: RawNewsItem["sport"]; onImage?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${onImage ? "text-white" : ""}`} style={onImage ? undefined : { color: SPORT_VAR[sport] }}>
      <SportGlyph sport={sport} size={14} aria-hidden style={onImage ? { color: SPORT_VAR[sport] } : undefined} />{SPORT_LABEL[sport]}
    </span>
  );
}

export function TeamTags({ keys, dir, max = 3, onImage = false }: { keys: string[]; dir: Map<string, TeamTag>; max?: number; onImage?: boolean }) {
  const tags = keys.map((k) => dir.get(k)).filter((t): t is TeamTag => !!t).slice(0, max);
  if (!tags.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Teams in this story">
      {tags.map((t) => (
        <li key={t.key} className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-1 pr-2.5 text-[11px] font-medium ${onImage ? "border-white/20 bg-black/45 text-white backdrop-blur-sm" : "border-line bg-bg/50 text-ink-2"}`}>
          {t.logo ? <Crest src={t.logo} size={16} fallback={<span className="h-4 w-4" />} /> : <span className="h-4 w-1" />}
          {t.label}
        </li>
      ))}
    </ul>
  );
}
