"use client";

import type { PublicFeed } from "@/data/feed-types";
import { useApp } from "../AppState";
import { useHydrated } from "../ui/client";
import { ExternalIcon } from "../ui/Icons";
import { NewsImage, timeAgo } from "./shared";

/** Recent headlines that mention either team (the page's feed slice holds only those). */
export function TeamNews({ feed, home, away }: { feed: PublicFeed; home: string; away: string }) {
  const { now } = useApp();
  const hydrated = useHydrated();
  const items = feed.news ?? [];
  if (!items.length) return <p className="text-sm text-muted">No recent headlines mention {home} or {away}.</p>;
  return (
    <ul className="-my-2 divide-y divide-line">
      {items.map((n) => (
        <li key={n.id} className="py-3">
          <a href={n.url} target="_blank" rel="noopener noreferrer" className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-blue">
            <span className="flex items-start gap-3">
              <NewsImage n={n} glyph={24} className="h-14 w-20 shrink-0 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium leading-snug text-ink group-hover:underline group-hover:underline-offset-4">{n.title}</span>
                  <ExternalIcon size={14} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                </span>
                <span className="mt-1 block text-xs text-muted">
                  {n.source} · <time dateTime={n.published}>{hydrated ? timeAgo(n.published, now) : n.published.slice(0, 10)}</time>
                  <span className="sr-only"> (opens in a new tab)</span>
                </span>
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
