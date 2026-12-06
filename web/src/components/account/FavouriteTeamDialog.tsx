"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { saveFavourite, useAccount, type Favourite } from "@/lib/account";
import { useData } from "../DataContext";
import { useApp } from "../AppState";
import { TeamBadge } from "../ui/primitives";
import { Crest } from "../ui/Crest";
import { CheckIcon, CloseIcon, SearchIcon, StarIcon } from "../ui/Icons";
import { teamGroups, type TeamOption } from "./teams";

/**
 * "Pick your team": a league-by-league list of every team the site covers, with search.
 * Saved on the member's account. Closing without saving counts as "skip" when the dialog
 * opened by itself after log-in (`prompt`), so it does not come back on every page.
 */
export function FavouriteTeamDialog({ open, onClose, prompt = false }: { open: boolean; onClose: () => void; prompt?: boolean }) {
  const { feed } = useData();
  const acc = useAccount();
  const groups = useMemo(() => teamGroups(feed), [feed]);
  const current = acc.user?.favourite ?? null;
  const [league, setLeague] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Favourite | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);

  // Start from the member's current team (and its league) each time the dialog opens.
  const [openedAt, setOpenedAt] = useState(false);
  if (open !== openedAt) {
    setOpenedAt(open);
    if (open) {
      setPicked(current); setQuery(""); setError(null);
      setLeague(groups.find((g) => g.teams.some((t) => t.sport === current?.sport && t.key === current?.key))?.id ?? groups[0]?.id ?? null);
    }
  }

  const dismiss = async () => {
    if (busy) return;
    if (prompt && !acc.user?.favouriteAsked) { setBusy(true); await saveFavourite(null); setBusy(false); }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLElement>("input[type=search]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); void dismiss(); }
      if (e.key === "Tab" && dialog.current) {
        const list = [...dialog.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([type=radio])")];
        const first = list[0], last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bind once per opening
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const shown: TeamOption[] = q
    ? groups.flatMap((g) => g.teams).filter((t) => t.label.toLowerCase().includes(q) || t.alt.toLowerCase().includes(q)).slice(0, 40)
    : groups.find((g) => g.id === league)?.teams ?? [];
  const pickedTeam = picked && groups.flatMap((g) => g.teams).find((t) => t.sport === picked.sport && t.key === picked.key);

  const save = async () => {
    if (!picked) return;
    setBusy(true); setError(null);
    const err = await saveFavourite(picked);
    setBusy(false);
    if (err) setError(err); else onClose();
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => void dismiss()}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="fav-h" aria-describedby="fav-d" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl animate-[fadeIn_.25s_ease] flex-col overflow-hidden rounded-t-3xl border border-line bg-surface sm:rounded-3xl">
        <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold-ink"><StarIcon size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="fav-h" className="font-display text-lg font-semibold text-ink">{current ? "Change your team" : "Pick your favourite team"}</h2>
            <p id="fav-d" className="mt-0.5 text-sm text-muted">We&apos;ll put their next match and latest news at the top of the predictions. You can change it any time in your account.</p>
          </div>
          <button type="button" onClick={() => void dismiss()} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label={prompt ? "Skip for now" : "Close"}><CloseIcon size={18} /></button>
        </div>

        <div className="space-y-3 border-b border-line px-5 py-3 sm:px-6">
          <label className="relative block">
            <span className="sr-only">Search teams</span>
            <SearchIcon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search all teams"
              className="h-10 w-full rounded-xl border border-line bg-bg/60 pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-blue/40" />
          </label>
          {!q && (
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:-mx-6 sm:px-6" role="group" aria-label="League">
              {groups.map((g) => (
                <button key={g.id} type="button" onClick={() => setLeague(g.id)} aria-pressed={league === g.id}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${league === g.id ? "border-blue bg-blue/15 text-ink" : "border-line text-muted hover:border-line-strong hover:text-ink"}`}>
                  {g.logo && <Crest src={g.logo} size={16} rounded fallback={null} />}{g.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* The scroll box is a div: a fieldset does not shrink and scroll inside a flex column. */}
        <div className="min-h-[160px] flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
        <fieldset className="min-w-0">
          <legend className="sr-only">{q ? `Teams matching ${query}` : `${groups.find((g) => g.id === league)?.name ?? ""} teams`}</legend>
          {shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">{groups.length ? `No team matches "${query}".` : "Team lists are not available right now."}</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {shown.map((t) => {
                const sel = picked?.sport === t.sport && picked.key === t.key;
                return (
                  <label key={`${t.sport}:${t.key}`} className={`relative flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue ${sel ? "border-blue bg-blue/10" : "border-line hover:border-line-strong hover:bg-surface-2/60"}`}>
                    <input type="radio" name="fav-team" className="sr-only" checked={sel} onChange={() => setPicked({ sport: t.sport, key: t.key })} />
                    <TeamBadge short={t.short} color={t.color} logo={t.logo} size={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{t.label}</span>
                      {q && <span className="block truncate text-[11px] text-muted">{t.league}</span>}
                    </span>
                    {sel && <CheckIcon size={16} className="shrink-0 text-blue-ink" aria-hidden />}
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-5 py-4 sm:px-6">
          <p className="min-w-0 flex-1 basis-full truncate text-sm text-muted sm:basis-auto" aria-live="polite">
            {error ? <span className="text-red">{error}</span> : pickedTeam ? <>Selected: <span className="font-semibold text-ink">{pickedTeam.label}</span></> : "No team selected"}
          </p>
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={() => void dismiss()} disabled={busy} className="h-10 rounded-xl px-4 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50">{prompt ? "Skip for now" : "Cancel"}</button>
            <button type="button" onClick={() => void save()} disabled={!picked || busy || (picked.sport === current?.sport && picked.key === current.key)}
              className="h-10 rounded-xl bg-green px-5 text-sm font-semibold text-on-accent hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? "Saving…" : "Save team"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const noop = () => () => {};

/** Opens the picker once after log-in or sign-up, until the member picks a team or skips. */
export function FavouriteTeamPrompt() {
  const acc = useAccount();
  const { checkout } = useApp();
  // Read in the browser only (the prompt never renders on the server): no pathname hook needed.
  const path = useSyncExternalStore(noop, () => window.location.pathname, () => "");
  const [closed, setClosed] = useState(false);
  const due = acc.status === "user" && !!acc.user && !acc.user.favourite && !acc.user.favouriteAsked && !closed && !checkout && !/^\/(login|signup)/.test(path);
  return <FavouriteTeamDialog open={due} prompt onClose={() => setClosed(true)} />;
}
