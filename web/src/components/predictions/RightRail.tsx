"use client";

import { useEffect, useState } from "react";
import type { SportId } from "@/data/types";
import { useAccount } from "@/lib/account";
import { competitionById } from "@/data/mock";
import { useData } from "../DataContext";
import { useApp, scrollToId } from "../AppState";
import { useHydrated } from "../ui/client";
import { useEntitlements } from "@/lib/entitlements";
import { CheckIcon, CrownIcon, LockIcon, XIcon } from "../ui/Icons";
import { SPORT_VAR, SportChip } from "../ui/primitives";

function TipOfTheDay() {
  const { now } = useApp();
  const hydrated = useHydrated();
  const data = useData();
  const ent = useEntitlements();
  const rawTip = hydrated ? data.tip(now) : null;
  const tip = rawTip ? ent.resolve(rawTip) : null;
  const open = hydrated && ent.paid && !!tip && !(tip.kind === "match" && tip.gated);
  const title = tip ? (tip.kind === "match" ? `${tip.home.name} vs ${tip.away.name}` : tip.name) : "";
  return (
    <section aria-labelledby="tip-h" className="relative overflow-hidden rounded-2xl border border-gold/40 bg-gradient-to-b from-gold/[0.10] to-surface p-4">
      <div className="flex items-center justify-between">
        <h3 id="tip-h" className="font-display text-sm font-semibold text-ink">Tip of the Day</h3>
        <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-bold text-gold-ink ring-1 ring-gold/40"><CrownIcon size={12} />Pro</span>
      </div>
      <div className="relative mt-3">
        <div className={open ? "" : "select-none blur-[6px]"} aria-hidden={!open}>
          {hydrated && !rawTip ? (
            <p className="text-sm text-muted">No fixtures in the next 36 hours. The next tip appears once the fixture list refreshes.</p>
          ) : tip ? (
            <>
              <p className="text-xs text-muted">{competitionById(tip.competitionId).name}</p>
              <p className="mt-1 font-semibold text-ink">{title}</p>
              <p className="mt-2 text-sm text-ink-2">{tip.kind === "match" && tip.source === "live" ? tip.prediction.probs?.reduce((a, b) => (b.pct > a.pct ? b : a)).label ?? tip.prediction.tag : tip.prediction.tag} · <span className="tnum">{tip.prediction.confidencePct}%</span> chance</p>
              {open && <p className="mt-2 text-xs leading-relaxed text-muted">{tip.prediction.analysis}</p>}
            </>
          ) : <div className="space-y-2"><div className="skeleton h-3 w-24 rounded" /><div className="skeleton h-4 w-44 rounded" /><div className="skeleton h-3 w-32 rounded" /></div>}
        </div>
        {!open && (!hydrated || rawTip) && <div className="absolute inset-0 grid place-items-center">
          <button onClick={() => scrollToId("pricing")} className="inline-flex items-center gap-1.5 rounded-lg bg-bg/80 px-3 py-1.5 text-xs font-semibold text-gold-ink ring-1 ring-gold/40 backdrop-blur hover:bg-bg">
            <LockIcon size={13} /> Unlock today&apos;s tip
          </button>
        </div>}
      </div>
    </section>
  );
}

type Accuracy = { sport: SportId; label: string; pct: number; n: number; window?: string };

/** Premium, Pro and admin accounts see model accuracy; it is not sent to anyone else. */
function useCanSeeAccuracy() {
  const acc = useAccount();
  return acc.status === "user" && !!acc.user && (acc.user.premium || acc.user.admin);
}

/** Hit rate by sport (Premium). Horizontal bars, direct labels, per-bar tooltip, table for screen readers. */
function AccuracyChart() {
  const [hover, setHover] = useState<number | null>(null);
  const [res, setRes] = useState<{ accuracy: Accuracy[]; live: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/accuracy", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive && d) setRes(d); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!res) return <div className="skeleton h-[188px] rounded-2xl" aria-hidden />;
  if (!res.accuracy.length) return null;
  const ACCURACY_30D = res.accuracy;
  return (
    <section aria-labelledby="acc-h" className="rounded-2xl border border-line bg-surface p-4">
      <h3 id="acc-h" className="flex items-center gap-1.5 font-display text-sm font-semibold text-ink">Model accuracy<CrownIcon size={12} className="text-gold-ink" aria-label="Pro and Premium" /></h3>
      <p className="text-[11px] text-muted">{res.live ? "Share of picks that landed · predictions made before each game (backtest)" : "Share of predictions that landed · illustrative"}</p>
      <ul className="mt-4 space-y-3" aria-hidden>
        {ACCURACY_30D.map((a, i) => (
          <li key={a.sport} className="relative" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-ink-2"><span className="h-2 w-2 rounded-sm" style={{ background: SPORT_VAR[a.sport] }} />{a.label}</span>
              <span className={`tnum font-semibold ${a.pct >= 65 ? "text-gold-ink" : "text-ink"}`}>{a.pct}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-line py-px">
              <div className="h-full rounded-full transition-opacity" style={{ width: `${a.pct}%`, background: SPORT_VAR[a.sport], opacity: hover === null || hover === i ? 1 : 0.45 }} />
            </div>
            {hover === i && (
              <div className="pointer-events-none absolute -top-9 right-0 z-10 whitespace-nowrap rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[11px] text-ink-2 shadow-lg">
                <span className="tnum font-semibold text-ink">{Math.round((a.pct / 100) * a.n)}</span> of <span className="tnum">{a.n}</span> picks hit{"window" in a && a.window ? <span className="block text-muted">{a.window}</span> : null}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="sr-only"><table>
        <caption>Prediction accuracy by sport</caption>
        <thead><tr><th>Sport</th><th>Accuracy</th><th>Predictions</th><th>Period</th></tr></thead>
        <tbody>{ACCURACY_30D.map((a) => <tr key={a.sport}><td>{a.label}</td><td>{a.pct}%</td><td>{a.n}</td><td>{a.window ?? ""}</td></tr>)}</tbody>
      </table></div>
    </section>
  );
}

function RecentResults() {
  const RECENT_RESULTS = useData().recent;
  return (
    <section aria-labelledby="rr-h" className="rounded-2xl border border-line bg-surface p-4">
      <h3 id="rr-h" className="font-display text-sm font-semibold text-ink">Recent results</h3>
      <ul className="mt-3 divide-y divide-line">
        {RECENT_RESULTS.map((r) => (
          <li key={r.match + r.pick} className="flex items-center gap-3 py-2.5">
            <SportChip sport={r.sport} size={28} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-ink">{r.match}</p>
              <p className="text-[11px] text-muted">Pick: {r.pick}</p>
            </div>
            <span className={`grid h-6 w-6 place-items-center rounded-full ${r.hit ? "bg-green/15 text-green-ink" : "bg-red/15 text-red"}`} aria-label={r.hit ? "Hit" : "Miss"}>
              {r.hit ? <CheckIcon size={13} /> : <XIcon size={13} />}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RightRail() {
  const accuracy = useCanSeeAccuracy();
  return (
    <aside aria-label="Insights" className="grid gap-4 sm:grid-cols-2 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-[88px] xl:grid-cols-1 xl:self-start">
      <TipOfTheDay />
      {accuracy && <AccuracyChart />}
      <div className={accuracy ? "sm:col-span-2 xl:col-span-1" : ""}><RecentResults /></div>
    </aside>
  );
}
