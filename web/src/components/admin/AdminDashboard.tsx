"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatNaira } from "@/data/plans";
import { useAccount } from "@/lib/account";
import { useApp } from "../AppState";
import { useHydrated } from "../ui/client";
import { CheckIcon, ClockIcon, CrownIcon, RefreshIcon, SearchIcon, ShieldIcon, UserIcon, XIcon } from "../ui/Icons";

interface User { username: string; is_premium: boolean; is_admin: boolean; predictions_today: number; predictions_total: number; created_at: string }
interface Payment { reference: string; username: string; amount_kobo: number; currency: string; status: string; created_at: string; verified_at: string | null }
interface Action { created_at: string; admin_username: string; action: string; target_username: string }
interface Health {
  generatedAt: string;
  football: { fixtures: number; predicted: number; upcoming: number; leagues: number };
  nba: { games: number; predicted: number };
  news: number;
  missing: { id: string; match: string; kickoff: string; status: string }[];
  nbaMissing: number;
  accuracy: { sport: string; label: string; pct: number; n: number; window?: string }[];
}
interface Data { me: string; users: User[]; payments: Payment[]; actions: Action[]; health: Health | null }

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
const fmtDateTime = (iso: string) => new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function ago(iso: string, now: Date) {
  const m = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60000));
  return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`;
}
const ACTION_LABEL: Record<string, string> = { promote: "made Premium", demote: "removed Premium from", reset_counter: "reset today's count for" };

/* ------------------------------ pieces ------------------------------ */

function Tile({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted"><span className="text-ink-2" aria-hidden>{icon}</span>{label}</p>
      <p className="tnum mt-2 font-display text-[28px] font-bold leading-none text-ink">{value}</p>
      {sub && <p className="mt-1.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

function Panel({ id, title, sub, children, action, className = "" }: { id: string; title: string; sub?: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`min-w-0 rounded-2xl border border-line bg-surface p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={id} className="font-display text-base font-semibold text-ink">{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const STATUS: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  success: { label: "Paid", cls: "bg-green/15 text-green-ink", icon: <CheckIcon size={11} /> },
  pending: { label: "Pending", cls: "bg-gold/15 text-gold-ink", icon: <ClockIcon size={11} /> },
  failed: { label: "Failed", cls: "bg-red/15 text-red", icon: <XIcon size={11} /> },
};
function StatusPill({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: "bg-surface-2 text-muted", icon: null };
  return <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${s.cls}`}>{s.icon}{s.label}</span>;
}

/** Sign-ups per week, last 8 weeks. One series: bars in one colour, no legend; tooltip on hover/focus; table for screen readers. */
function SignupChart({ users, now }: { users: User[]; now: Date }) {
  const [hover, setHover] = useState<number | null>(null);
  const weeks = useMemo(() => {
    const day = 864e5, end = now.getTime();
    return Array.from({ length: 8 }, (_, i) => {
      const to = end - (7 - i) * 7 * day, from = to - 7 * day;
      return { from, to, n: users.filter((u) => { const t = Date.parse(u.created_at); return t > from && t <= to; }).length };
    });
  }, [users, now]);
  const max = Math.max(1, ...weeks.map((w) => w.n));
  const label = (w: { from: number }) => new Date(w.from + 864e5).toLocaleDateString([], { day: "numeric", month: "short" });
  const H = 140;
  return (
    <div>
      <div className="relative flex h-[164px] items-end gap-2 border-b border-line pb-px" aria-hidden>
        {[0.5, 1].map((g) => <span key={g} className="absolute inset-x-0 border-t border-dashed border-line/70" style={{ bottom: g * H + 1 }} />)}
        <span className="absolute -top-1 left-0 text-[10px] text-muted">{max}</span>
        {weeks.map((w, i) => (
          <div key={i} className="relative flex h-full flex-1 items-end justify-center" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className="w-full max-w-[36px] rounded-t-[4px] bg-blue transition-opacity" style={{ height: Math.max(w.n ? 4 : 0, (w.n / max) * H), opacity: hover === null || hover === i ? 1 : 0.5 }} />
            {w.n > 0 && hover === null && i === weeks.length - 1 && <span className="tnum absolute text-[11px] font-semibold text-ink" style={{ bottom: (w.n / max) * H + 4 }}>{w.n}</span>}
            {hover === i && (
              <span className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[11px] text-ink-2 shadow-lg" style={{ bottom: (w.n / max) * H + 8 }}>
                <b className="tnum text-ink">{w.n}</b> sign-up{w.n === 1 ? "" : "s"} · week of {label(w)}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2 text-[10px] text-muted" aria-hidden>{weeks.map((w, i) => <span key={i} className="flex-1 text-center">{i % 2 === 1 || i === weeks.length - 1 ? label(w) : ""}</span>)}</div>
      <div className="sr-only"><table>
        <caption>New members per week, last 8 weeks</caption>
        <thead><tr><th>Week starting</th><th>Sign-ups</th></tr></thead>
        <tbody>{weeks.map((w, i) => <tr key={i}><td>{label(w)}</td><td>{w.n}</td></tr>)}</tbody>
      </table></div>
    </div>
  );
}

/* ------------------------------ dashboard ------------------------------ */

type Filter = "all" | "premium" | "free" | "admin";

export function AdminDashboard() {
  const acc = useAccount();
  const { now } = useApp();
  const hydrated = useHydrated();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [showAll, setShowAll] = useState({ users: false, payments: false, log: false });

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await fetch("/api/admin", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? "Could not load the dashboard.");
      setData(d as Data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the dashboard.");
    }
  }, []);
  const isAdmin = acc.status === "user" && !!acc.user?.admin;
  useEffect(() => { if (isAdmin) queueMicrotask(() => void load()); }, [isAdmin, load]);

  const act = async (u: User, action: "premium" | "free" | "reset") => {
    const what = action === "premium" ? `Give ${u.username} Premium?` : action === "free" ? `Remove Premium from ${u.username}?` : `Reset ${u.username}'s free predictions for today?`;
    if (!window.confirm(`${what}\n\nThis is recorded in the admin log.`)) return;
    setBusy(`${u.username}:${action}`); setNotice(null);
    try {
      const r = await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, username: u.username }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? "That didn't work. Try again.");
      setNotice(action === "premium" ? `${u.username} now has Premium.` : action === "free" ? `${u.username} is back on the free plan.` : `${u.username}'s count for today is reset.`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally { setBusy(null); }
  };

  if (acc.status === "loading" || (isAdmin && !data && !error)) {
    return <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6"><div className="skeleton h-24 rounded-2xl" /><div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-28 rounded-2xl" />)}</div><div className="skeleton mt-6 h-80 rounded-2xl" /></div>;
  }
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center sm:px-6">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted"><ShieldIcon size={26} /></span>
        <h1 className="mt-5 font-display text-2xl font-bold text-ink">Admins only</h1>
        <p className="mt-2 text-sm text-muted">{acc.user ? "This page is for PredictArena administrators." : "Log in with an admin account to open the dashboard."}</p>
        <div className="mt-6 flex justify-center gap-3">
          {acc.user ? <Link href="/account" className="rounded-xl border border-line-strong px-5 py-2.5 text-sm font-semibold text-ink">My account</Link>
            : <Link href="/login?next=/admin" className="rounded-xl bg-green px-5 py-2.5 text-sm font-bold text-on-accent">Log in</Link>}
        </div>
      </div>
    );
  }
  if (!data) {
    return <div className="mx-auto max-w-lg px-4 py-24 text-center sm:px-6"><p role="alert" className="text-sm text-red">{error}</p><button onClick={() => void load()} className="mt-4 rounded-xl border border-line-strong px-4 py-2 text-sm font-semibold text-ink">Try again</button></div>;
  }

  const { users, payments, actions, health } = data;
  const week = now.getTime() - 7 * 864e5;
  const premium = users.filter((u) => u.is_premium).length;
  const newThisWeek = users.filter((u) => Date.parse(u.created_at) > week).length;
  const usedToday = users.filter((u) => !u.is_premium).reduce((n, u) => n + u.predictions_today, 0);
  const paid = payments.filter((p) => p.status === "success");
  const revenue = paid.reduce((n, p) => n + p.amount_kobo, 0) / 100;
  const pending = payments.filter((p) => p.status === "pending").length;
  const stale = health ? now.getTime() - Date.parse(health.generatedAt) > 14 * 3600e3 : false;

  const q = query.trim().toLowerCase();
  const shownUsers = users
    .filter((u) => (filter === "all" || (filter === "premium" ? u.is_premium : filter === "free" ? !u.is_premium : u.is_admin)) && (!q || u.username.includes(q)))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const counts: Record<Filter, number> = { all: users.length, premium, free: users.length - premium, admin: users.filter((u) => u.is_admin).length };
  const btn = "inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-50";

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-12">
      {/* Admin header: deliberately unlike the member pages */}
      <div className="relative overflow-hidden rounded-2xl border border-blue/30 bg-[linear-gradient(120deg,color-mix(in_oklab,var(--color-blue)_16%,var(--color-surface)),var(--color-surface)_60%)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-blue/20 text-blue-ink"><ShieldIcon size={24} /></span>
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-md bg-blue/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-ink">Admin mode</p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">Admin dashboard</h1>
              <p className="text-sm text-muted">Signed in as <b className="text-ink-2">{data.me}</b> · members and payments from Supabase, predictions from the model feed</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => void load()} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong px-4 text-sm font-semibold text-ink hover:border-ink-2"><RefreshIcon size={15} />Refresh</button>
            <Link href="/" className="inline-flex h-10 items-center rounded-xl bg-blue px-4 text-sm font-semibold text-white hover:brightness-110">View site</Link>
          </div>
        </div>
      </div>

      {notice && <p role="status" className="mt-4 rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-ink-2">{notice}</p>}

      {/* Key numbers */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Tile icon={<UserIcon size={13} />} label="Members" value={users.length.toLocaleString()} sub={`${newThisWeek} new this week`} />
        <Tile icon={<CrownIcon size={13} />} label="Premium" value={premium.toLocaleString()} sub={users.length ? `${Math.round((premium / users.length) * 100)}% of members` : undefined} />
        <Tile icon={<CheckIcon size={13} />} label="Free picks used today" value={usedToday.toLocaleString()} sub="Across free members (resets at midnight UTC)" />
        <Tile icon={<CrownIcon size={13} />} label="Payments confirmed" value={formatNaira(revenue)} sub={`${paid.length} paid · ${pending} pending`} />
        <Tile icon={<ClockIcon size={13} />} label="Data refreshed" value={hydrated && health ? ago(health.generatedAt, now) : "—"} sub={health ? (stale ? "Older than 14 hours: check the update job" : fmtDateTime(health.generatedAt)) : "No feed file yet"} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Data health */}
        <Panel id="health-h" title="Data health" sub="What the site is serving right now" className="lg:col-span-2">
          {health ? (
            <>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Football fixtures", `${health.football.fixtures}`, `${health.football.predicted} with a prediction`],
                  ["Upcoming", `${health.football.upcoming}`, `${health.football.leagues} leagues`],
                  ["NBA games", `${health.nba.games}`, `${health.nba.predicted} with a prediction`],
                  ["Headlines", `${health.news}`, "BBC, Guardian, CBS"],
                ].map(([k, v, s]) => (
                  <div key={k} className="rounded-xl border border-line bg-bg/40 p-3">
                    <dt className="text-[11px] text-muted">{k}</dt>
                    <dd className="tnum mt-0.5 text-xl font-bold text-ink">{v}</dd>
                    <dd className="text-[11px] text-muted">{s}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4">
                {health.missing.length === 0 && health.nbaMissing === 0 ? (
                  <p className="flex items-center gap-2 rounded-xl border border-green/30 bg-green/[0.07] px-3 py-2.5 text-sm text-ink-2"><CheckIcon size={15} className="text-green-ink" />All results from the past week are in.</p>
                ) : (
                  <div className="rounded-xl border border-gold/40 bg-gold/[0.07] p-3">
                    <p className="flex items-center gap-2 text-sm font-semibold text-ink"><ClockIcon size={15} className="text-gold-ink" />{health.missing.length + health.nbaMissing} finished {health.missing.length + health.nbaMissing === 1 ? "game is" : "games are"} still missing a result</p>
                    <p className="mt-0.5 text-xs text-muted">They should fill in at the next update. If they stay, run <code className="rounded bg-surface-2 px-1">scripts\update_fixtures.bat</code>.</p>
                    <ul className="mt-2 grid gap-1 text-xs text-ink-2 sm:grid-cols-2">
                      {health.missing.slice(0, 10).map((m) => <li key={m.id}>{m.match} <span className="text-muted">· {fmtDateTime(m.kickoff)} · {m.status.toLowerCase()}</span></li>)}
                      {health.nbaMissing > 0 && <li>{health.nbaMissing} NBA game{health.nbaMissing === 1 ? "" : "s"}</li>}
                    </ul>
                  </div>
                )}
              </div>
            </>
          ) : <p className="text-sm text-muted">No feed file yet: the site is showing sample data. Run the update job to create it.</p>}
        </Panel>

        <Panel id="signup-h" title="New members" sub="Sign-ups per week, last 8 weeks">
          {hydrated && <SignupChart users={users} now={now} />}
        </Panel>
      </div>

      {/* Members */}
      <Panel id="members-h" title="Members" sub="Changes take effect at once and are recorded in the admin log" className="mt-6"
        action={
          <label className="relative block w-full sm:w-64">
            <span className="sr-only">Search members</span>
            <SearchIcon size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search username" className="h-9 w-full rounded-xl border border-line bg-bg/60 pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-blue focus:outline-none" />
          </label>
        }>
        <div role="group" aria-label="Show" className="mb-3 flex flex-wrap gap-2">
          {(["all", "premium", "free", "admin"] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${filter === f ? "border-blue bg-blue/15 text-ink" : "border-line text-muted hover:text-ink"}`}>
              {{ all: "All", premium: "Premium", free: "Free", admin: "Admins" }[f]} <span className="tnum text-muted">{counts[f]}</span>
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-muted">
              <th className="py-2 pr-3 font-semibold">Member</th><th className="py-2 pr-3 font-semibold">Plan</th><th className="py-2 pr-3 text-right font-semibold">Today</th><th className="py-2 pr-3 text-right font-semibold">All time</th><th className="py-2 pr-3 font-semibold">Joined</th><th className="py-2 text-right font-semibold">Actions</th>
            </tr></thead>
            <tbody>
              {(showAll.users ? shownUsers : shownUsers.slice(0, 25)).map((u) => (
                <tr key={u.username} className="border-b border-line/60 last:border-0">
                  <td className="py-2.5 pr-3"><span className="font-medium text-ink">{u.username}</span>{u.is_admin && <span className="ml-2 rounded bg-blue/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-blue-ink">Admin</span>}{u.username === data.me && <span className="ml-1.5 text-[11px] text-muted">(you)</span>}</td>
                  <td className="py-2.5 pr-3">{u.is_premium ? <span className="inline-flex items-center gap-1 text-gold-ink"><CrownIcon size={12} />Premium</span> : <span className="text-ink-2">Free</span>}</td>
                  <td className="tnum py-2.5 pr-3 text-right text-ink-2">{u.is_premium ? "—" : `${u.predictions_today} / 3`}</td>
                  <td className="tnum py-2.5 pr-3 text-right text-ink-2">{u.predictions_total}</td>
                  <td className="py-2.5 pr-3 text-ink-2">{fmtDate(u.created_at)}</td>
                  <td className="py-2.5 text-right">
                    <span className="inline-flex gap-1.5">
                      {u.is_premium
                        ? <button onClick={() => void act(u, "free")} disabled={!!busy || u.username === data.me} className={`${btn} border-line text-ink-2 hover:text-ink`} title={u.username === data.me ? "You can't remove your own Premium" : undefined}>Remove Premium<span className="sr-only"> from {u.username}</span></button>
                        : <button onClick={() => void act(u, "premium")} disabled={!!busy} className={`${btn} border-gold/40 text-gold-ink hover:bg-gold/10`}><CrownIcon size={12} />Give Premium<span className="sr-only"> to {u.username}</span></button>}
                      {!u.is_premium && <button onClick={() => void act(u, "reset")} disabled={!!busy || u.predictions_today === 0} className={`${btn} border-line text-ink-2 hover:text-ink`}><RefreshIcon size={12} />Reset today<span className="sr-only"> for {u.username}</span></button>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shownUsers.length === 0 && <p className="py-6 text-center text-sm text-muted">No members match.</p>}
          {shownUsers.length > 25 && <button onClick={() => setShowAll((s) => ({ ...s, users: !s.users }))} className="mt-3 text-sm font-semibold text-blue-ink hover:underline">{showAll.users ? "Show fewer" : `Show all ${shownUsers.length}`}</button>}
        </div>
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Payments */}
        <Panel id="pay-h" title="Payments" sub="Paystack checkouts, newest first" className="lg:col-span-2">
          {payments.length === 0 ? <p className="text-sm text-muted">No payments yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-muted">
                  <th className="py-2 pr-3 font-semibold">Date</th><th className="py-2 pr-3 font-semibold">Member</th><th className="py-2 pr-3 text-right font-semibold">Amount</th><th className="py-2 pr-3 font-semibold">Status</th><th className="py-2 font-semibold">Reference</th>
                </tr></thead>
                <tbody>
                  {(showAll.payments ? payments : payments.slice(0, 10)).map((p) => (
                    <tr key={p.reference} className="border-b border-line/60 last:border-0">
                      <td className="py-2.5 pr-3 text-ink-2">{fmtDateTime(p.created_at)}</td>
                      <td className="py-2.5 pr-3 font-medium text-ink">{p.username}</td>
                      <td className="tnum py-2.5 pr-3 text-right text-ink">{formatNaira(p.amount_kobo / 100)}</td>
                      <td className="py-2.5 pr-3"><StatusPill status={p.status} /></td>
                      <td className="py-2.5 font-mono text-[11px] text-muted">{p.reference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {payments.length > 10 && <button onClick={() => setShowAll((s) => ({ ...s, payments: !s.payments }))} className="mt-3 text-sm font-semibold text-blue-ink hover:underline">{showAll.payments ? "Show fewer" : `Show all ${payments.length}`}</button>}
            </div>
          )}
        </Panel>

        {/* Model accuracy */}
        <Panel id="accuracy-h" title="Model accuracy" sub="Share of picks that landed (backtest)">
          {health?.accuracy.length ? (
            <ul className="space-y-3">
              {health.accuracy.map((a) => (
                <li key={a.sport}>
                  <div className="flex items-baseline justify-between text-sm"><span className="text-ink-2">{a.label}</span><span className="tnum font-semibold text-ink">{a.pct}%</span></div>
                  <div className="mt-1 h-2 rounded-full bg-line"><div className="h-full rounded-full bg-blue" style={{ width: `${a.pct}%` }} /></div>
                  <p className="mt-0.5 text-[11px] text-muted">{a.n.toLocaleString()} picks{a.window ? ` · ${a.window}` : ""}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No accuracy figures in the feed yet.</p>}
        </Panel>
      </div>

      {/* Admin log */}
      <Panel id="log-h" title="Admin log" sub="Every manual change, by whom and when" className="mt-6">
        {actions.length === 0 ? <p className="text-sm text-muted">No admin actions yet.</p> : (
          <>
            <ol className="divide-y divide-line/60">
              {(showAll.log ? actions : actions.slice(0, 8)).map((a, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                  <span className="text-ink-2"><b className="text-ink">{a.admin_username}</b> {ACTION_LABEL[a.action] ?? a.action} <b className="text-ink">{a.target_username}</b></span>
                  <time dateTime={a.created_at} className="text-xs text-muted">{fmtDateTime(a.created_at)}</time>
                </li>
              ))}
            </ol>
            {actions.length > 8 && <button onClick={() => setShowAll((s) => ({ ...s, log: !s.log }))} className="mt-2 text-sm font-semibold text-blue-ink hover:underline">{showAll.log ? "Show fewer" : `Show all ${actions.length}`}</button>}
          </>
        )}
      </Panel>
    </div>
  );
}
