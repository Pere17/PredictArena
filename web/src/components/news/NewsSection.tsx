"use client";

import { useMemo, useState } from "react";
import type { RawNewsItem } from "@/data/feed-types";
import { useApp } from "../AppState";
import { useData } from "../DataContext";
import { Reveal, Tabs, useHydrated } from "../ui/client";
import { ExternalIcon } from "../ui/Icons";
import { SectionHeading } from "../ui/primitives";
import { NewsImage, SPORT_LABEL, SportChip, TeamTags, teamDirectory, timeAgo, type TeamTag } from "./shared";

type Filter = "all" | RawNewsItem["sport"];
const FIRST = 8; // lead takes two slots: 8 stories fill three rows of three
const MORE = 9;
const PHONE_FIRST = 3; // phones: the lead story and three more until "More headlines"

function Meta({ n, onImage = false }: { n: RawNewsItem; onImage?: boolean }) {
  const { now } = useApp();
  const hydrated = useHydrated();
  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${onImage ? "text-white/75" : "text-muted"}`}>
      <SportChip sport={n.sport} onImage={onImage} />
      <span aria-hidden>·</span>
      <span className={`font-medium ${onImage ? "text-white" : "text-ink-2"}`}>{n.source}</span>
      <span aria-hidden>·</span>
      <time dateTime={n.published} className="tnum">{hydrated ? timeAgo(n.published, now) : n.published.slice(0, 10)}</time>
    </p>
  );
}

const linkCls = "outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-blue group-hover:underline group-hover:underline-offset-4";

/** The top story: photo fills the card, headline over a dark fade (white text in both themes). */
function LeadStory({ n, dir }: { n: RawNewsItem; dir: Map<string, TeamTag> }) {
  return (
    <article className="group relative flex h-full min-h-[420px] flex-col justify-end overflow-hidden rounded-2xl border border-line bg-surface-2 transition-colors hover:border-line-strong focus-within:border-line-strong">
      <NewsImage n={n} glyph={140} className="!absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/0" aria-hidden />
      <div className="relative flex flex-col gap-3 p-5 sm:p-8">
        <Meta n={n} onImage />
        <h3 className="max-w-3xl font-display text-2xl font-bold leading-tight text-white sm:text-[32px]">
          <a href={n.url} target="_blank" rel="noopener noreferrer" className={`${linkCls} group-hover:decoration-white/50`}>
            {n.title}<span className="sr-only"> (opens {n.source} in a new tab)</span>
          </a>
        </h3>
        {n.summary && <p className="line-clamp-3 max-w-3xl text-sm leading-relaxed text-white/80 sm:text-base">{n.summary}</p>}
        <div className="flex items-end justify-between gap-3 pt-1">
          <TeamTags keys={n.teams} dir={dir} max={4} onImage />
          <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-medium text-white/80 transition-colors group-hover:text-white" aria-hidden>
            Read <ExternalIcon size={13} />
          </span>
        </div>
      </div>
    </article>
  );
}

function Story({ n, dir, className = "" }: { n: RawNewsItem; dir: Map<string, TeamTag>; className?: string }) {
  return (
    <article className={`group relative flex h-full flex-row overflow-hidden rounded-2xl border border-line bg-surface transition-colors hover:border-line-strong focus-within:border-line-strong sm:flex-col ${className}`}>
      <NewsImage n={n} glyph={40} className="min-h-[84px] w-24 shrink-0 self-stretch sm:aspect-[16/9] sm:min-h-0 sm:w-auto" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3 sm:gap-3 sm:p-5">
        <Meta n={n} />
        <h3 className="line-clamp-3 font-display text-sm font-semibold leading-snug text-ink sm:line-clamp-none sm:text-base">
          <a href={n.url} target="_blank" rel="noopener noreferrer" className={`${linkCls} group-hover:decoration-line-strong`}>
            {n.title}<span className="sr-only"> (opens {n.source} in a new tab)</span>
          </a>
        </h3>
        {n.summary && <p className="line-clamp-3 hidden text-sm leading-relaxed text-muted sm:block">{n.summary}</p>}
        <div className="mt-auto hidden items-end justify-between gap-3 pt-1 sm:flex">
          <TeamTags keys={n.teams} dir={dir} max={2} />
          <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted transition-colors group-hover:text-ink" aria-hidden>
            Read <ExternalIcon size={13} />
          </span>
        </div>
      </div>
    </article>
  );
}

export function NewsSection() {
  const data = useData();
  const news = useMemo(() => data.feed?.news ?? [], [data.feed]);
  const dir = useMemo(() => teamDirectory(data.feed), [data.feed]);
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(FIRST);

  if (!news.length) return null;

  const sports = (Object.keys(SPORT_LABEL) as RawNewsItem["sport"][]).filter((s) => news.some((n) => n.sport === s));
  const list = filter === "all" ? news : news.filter((n) => n.sport === filter);
  const [lead, ...rest] = list.slice(0, shown);
  const sources = [...new Set(news.map((n) => n.source))];
  const pick = (f: Filter) => { setFilter(f); setShown(FIRST); };

  return (
    <section id="news" aria-labelledby="news-h" className="relative py-12 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeading eyebrow="Sports News" eyebrowColor="var(--color-blue-ink)" title={<span id="news-h">The latest from around the game</span>}
            sub="Headlines from leading sports desks, refreshed with every data update. Open a story to read it in full on the publisher's site." />
        </Reveal>

        <div className="mt-8 rounded-2xl border border-line bg-surface/60 p-2">
          <Tabs idPrefix="news" label="News by sport" value={filter} onChange={pick}
            tabs={[{ id: "all" as Filter, label: <>All <span className="tnum text-muted">{news.length}</span></> },
              ...sports.map((s) => ({ id: s as Filter, label: <>{SPORT_LABEL[s]} <span className="tnum text-muted">{news.filter((n) => n.sport === s).length}</span></> }))]} />
        </div>

        <div id="news-panel" role="tabpanel" aria-labelledby={`news-tab-${filter}`} className="mt-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {lead && <div className="md:col-span-2"><LeadStory n={lead} dir={dir} /></div>}
            {rest.map((n, i) => <Story key={n.id} n={n} dir={dir} className={shown === FIRST && i >= PHONE_FIRST ? "max-sm:hidden" : ""} />)}
          </div>
          <div className="mt-6 flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
            <p className="text-xs text-muted">
              Headlines and summaries belong to {sources.join(", ").replace(/, ([^,]*)$/, " and $1")}. Stories about betting are left out.
            </p>
            {shown === FIRST && rest.length > PHONE_FIRST && (
              <button onClick={() => setShown((s) => s + MORE)} className="inline-flex h-10 shrink-0 items-center rounded-xl border border-line-strong px-5 text-sm font-semibold text-ink transition-colors hover:bg-surface-2 sm:hidden">
                More headlines <span className="tnum ml-1.5 text-muted">({list.length - 1 - PHONE_FIRST})</span>
              </button>
            )}
            {shown < list.length && (
              <button onClick={() => setShown((s) => s + MORE)} className={`h-10 shrink-0 items-center rounded-xl border border-line-strong px-5 text-sm font-semibold text-ink transition-colors hover:bg-surface-2 ${shown === FIRST ? "hidden sm:inline-flex" : "inline-flex"}`}>
                More headlines <span className="tnum ml-1.5 text-muted">({list.length - shown})</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
