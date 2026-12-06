"use client";

import { useId, useState } from "react";
import type { GolfEvent } from "@/data/types";
import { Flag } from "../ui/Flag";
import { ChevronDown } from "../ui/Icons";
import { Tabs } from "../ui/client";
import { ConfidenceMeter, PlayerAvatar } from "../ui/primitives";
import { LockedPredictionOverlay } from "./LockedPredictionOverlay";
import type { LockReason } from "@/lib/entitlements";

type TabId = "analysis" | "sg" | "course";
const toPar = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : `${n}`.replace("-", "−"));

export function GolfCard({ event, lockReason = null, onView }: { event: GolfEvent; lockReason?: LockReason; onView?: () => void }) {
  const e = event;
  const locked = lockReason !== null;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabId>("analysis");
  const uid = useId().replace(/:/g, "");
  const maxWin = Math.max(...e.leaderboard.map((p) => p.winPct));
  const tabLocked = locked && tab !== "course";

  return (
    <article className={`group rounded-2xl border bg-surface transition-[border-color,transform] duration-300 hover:-translate-y-0.5 ${open ? "border-line-strong" : "border-line hover:border-line-strong"}`}>
      <button type="button" onClick={() => { if (!open && !locked) onView?.(); setOpen((o) => !o); }} aria-expanded={open} aria-controls={`${uid}-body`} className="block w-full rounded-2xl p-4 text-left sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              {e.status === "live" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red/12 px-2 py-0.5 text-[11px] font-semibold text-red ring-1 ring-red/30"><span className="h-1.5 w-1.5 animate-pulse-live rounded-full bg-red" />LIVE</span>
              ) : e.status === "finished" ? (
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-line">Round complete</span>
              ) : (
                <span className="rounded-full bg-blue/10 px-2 py-0.5 text-[11px] font-semibold text-blue-ink ring-1 ring-blue/25">Upcoming</span>
              )}
              <span className="text-xs font-medium text-muted">{e.round}</span>
            </div>
            <h4 className="mt-2 font-display text-lg font-semibold text-ink">{e.name}</h4>
            <p className="text-xs text-muted">{e.course} · {e.location} · Par <span className="tnum">{e.par}</span> · <span className="tnum">{e.yardage.toLocaleString()}</span> yds</p>
          </div>
          <div className={`text-right ${locked ? "blur-[5px]" : ""}`}>
            <p className="text-[11px] uppercase tracking-wider text-muted">Projected winning score</p>
            <p className="tnum text-2xl font-bold text-ink">{toPar(e.prediction.score[0])}</p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <caption className="sr-only">Projected top 5 with win probabilities</caption>
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-muted">
                <th className="w-8 py-1.5 font-semibold">Pos</th><th className="py-1.5 font-semibold">Player</th>
                <th className="py-1.5 text-right font-semibold">To par</th><th className="py-1.5 text-right font-semibold">Thru</th><th className="w-[38%] py-1.5 pl-4 font-semibold">Win probability</th>
              </tr>
            </thead>
            <tbody>
              {e.leaderboard.map((p, i) => (
                <tr key={p.name} className="border-t border-line">
                  <td className="tnum py-2 text-muted">{i + 1}</td>
                  <td className="py-2"><span className="flex items-center gap-2"><PlayerAvatar name={p.name} size={24} /><Flag code={p.flag} /><span className="truncate font-medium text-ink">{p.name}</span></span></td>
                  <td className="tnum py-2 text-right font-semibold text-ink">{toPar(p.score)}</td>
                  <td className="tnum py-2 text-right text-muted">{p.thru}</td>
                  <td className="py-2 pl-4">
                    <span className={`flex items-center gap-2 ${locked && i > 0 ? "blur-[5px]" : ""}`}>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full" style={{ width: `${(p.winPct / maxWin) * 100}%`, background: p.winPct === maxWin ? "var(--color-gold)" : "var(--color-golf)" }} /></span>
                      <span className="tnum w-12 text-right text-xs font-semibold text-ink">{p.winPct}%</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
          <span className={locked ? "blur-[4px]" : ""}><ConfidenceMeter level={e.prediction.confidence} pct={e.prediction.confidencePct} /></span>
          <span className="inline-flex items-center gap-1 font-medium group-hover:text-ink">{open ? "Hide details" : "Tournament details"} <ChevronDown size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} /></span>
        </span>
      </button>

      <div className="accordion" data-open={open} id={`${uid}-body`}>
        <div>
          <div className="border-t border-line px-4 pb-5 pt-3 sm:px-5">
            <Tabs idPrefix={uid} label="Tournament details" size="sm" value={tab} onChange={setTab} locked={locked ? ["analysis", "sg"] : []}
              tabs={[{ id: "analysis", label: "Prediction" }, { id: "sg", label: "Strokes gained" }, { id: "course", label: "Course" }]} />
            <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${tab}`} className={`relative mt-4 ${tabLocked ? "min-h-[250px]" : "min-h-[140px]"}`}>
              <div className={tabLocked ? "pointer-events-none select-none blur-[7px]" : ""} aria-hidden={tabLocked}>
                {tab === "analysis" && (
                  <div className="space-y-3">
                    <p className="text-sm leading-relaxed text-ink-2"><b className="text-ink">{e.prediction.tag}.</b> {e.prediction.analysis}</p>
                    <ul className="space-y-2">{e.sgHighlights.map((h) => <li key={h} className="flex gap-2 text-sm text-ink-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-golf" />{h}</li>)}</ul>
                  </div>
                )}
                {tab === "sg" && (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm tnum">
                      <thead><tr className="text-[11px] text-muted"><th className="py-1.5 text-left font-semibold">Player</th>{["Off tee", "Approach", "Around green", "Putting", "Total"].map((h) => <th key={h} className="py-1.5 text-right font-semibold">{h}</th>)}</tr></thead>
                      <tbody>
                        {e.leaderboard.map((p) => {
                          const v = [p.sg.ott, p.sg.app, p.sg.arg, p.sg.putt];
                          const tot = v.reduce((s, x) => s + x, 0);
                          return (
                            <tr key={p.name} className="border-t border-line">
                              <td className="py-1.5 font-sans text-ink">{p.name}</td>
                              {v.map((x, i) => <td key={i} className={`py-1.5 text-right ${x >= 0 ? "text-ink-2" : "text-red"}`}>{x >= 0 ? "+" : "−"}{Math.abs(x).toFixed(2)}</td>)}
                              <td className="py-1.5 text-right font-bold text-ink">+{tot.toFixed(2)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <p className="mt-2 text-[11px] text-muted">Strokes gained per round versus the field average, season to date.</p>
                  </div>
                )}
                {tab === "course" && (
                  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[["Course", e.course], ["Location", e.location], ["Par", String(e.par)], ["Yardage", `${e.yardage.toLocaleString()} yds`]].map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-line bg-bg/40 p-3"><dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">{k}</dt><dd className="mt-1 text-sm font-medium text-ink">{v}</dd></div>
                    ))}
                  </dl>
                )}
              </div>
              {tabLocked && <LockedPredictionOverlay reason={lockReason} sport="golf" />}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
