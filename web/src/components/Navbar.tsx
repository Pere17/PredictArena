"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Logo } from "./Logo";
import { CloseIcon, CrownIcon, LogOutIcon, MenuIcon, MoonIcon, SearchIcon, ShieldIcon, SportGlyph, SunIcon, UserIcon } from "./ui/Icons";
import { logOut } from "@/lib/account";
import { useData } from "./DataContext";
import { scrollToId, useApp } from "./AppState";
import type { SportId } from "@/data/types";
import { useEntitlements } from "@/lib/entitlements";
import { useHydrated } from "./ui/client";
import { SPORT_VAR } from "./ui/primitives";

interface Hit { label: string; kind: "Competition" | "Team" | "Player" | "Tournament"; sport: SportId; }

/** Today's searchable names across all four sports. */
function useSearchIndex(now: Date, enabled: boolean): Hit[] {
  const data = useData();
  return useMemo(() => {
    if (!enabled) return [];
    const seen = new Set<string>();
    const out: Hit[] = [];
    const add = (h: Hit) => { const k = `${h.sport}|${h.label}`; if (!seen.has(k)) { seen.add(k); out.push(h); } };
    (["football", "basketball", "tennis", "golf"] as SportId[]).forEach((sp) => data.competitions(sp).forEach((c) => add({ label: c.name, kind: "Competition", sport: c.sport })));
    (["football", "basketball", "tennis", "golf"] as SportId[]).forEach((sp) =>
      data.fixtures(sp, 0, now).forEach((f) => {
        if (f.kind === "match") [f.home, f.away].forEach((s) => add({ label: s.name, kind: sp === "tennis" ? "Player" : "Team", sport: sp }));
        else { add({ label: f.name, kind: "Tournament", sport: sp }); f.leaderboard.forEach((p) => add({ label: p.name, kind: "Player", sport: sp })); }
      }));
    return out;
  }, [now, enabled, data]);
}

/** Account button: Log in / Go Premium for visitors; plan, usage and log-out for members. */
function AccountMenu() {
  const ent = useEntitlements();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (ent.status === "loading") return <span className="skeleton hidden h-10 w-28 rounded-xl sm:block" aria-hidden />;
  if (!ent.user) {
    return (
      <>
        <a href="/login" className="hidden h-10 items-center rounded-xl px-3 text-sm font-semibold text-ink-2 hover:text-ink sm:inline-flex">Log in</a>
        <button onClick={() => scrollToId("pricing")} className="hidden h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#F8DC8A] via-[#F2C14E] to-[#D79A1D] px-4 text-sm font-bold text-[#2A1C00] shadow-[0_0_24px_-6px_rgba(242,193,78,.6)] transition-transform hover:-translate-y-0.5 sm:inline-flex">
          <CrownIcon size={16} /> Upgrade
        </button>
      </>
    );
  }
  const u = ent.user;
  const planName = ent.paid ? (ent.isTop ? "Premium" : "Pro") : "Free";
  return (
    <div ref={ref} className="relative hidden sm:block">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${ent.paid ? "border-gold/50 bg-gold/10 text-gold-ink" : "border-line-strong text-ink"}`}>
        {ent.paid ? <CrownIcon size={16} /> : <UserIcon size={16} />}
        <span className="max-w-[9rem] truncate">{u.username}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 w-64 rounded-xl border border-line bg-surface p-4 text-sm shadow-2xl">
          <p className="truncate font-semibold text-ink">{u.username}</p>
          <p className="text-xs text-muted">{planName} plan{ent.paid ? ` · ${u.billing}` : ""}</p>
          {!ent.paid && <p className="mt-3 text-xs text-ink-2"><b className="tnum text-ink">{ent.left} of {ent.limit}</b> free predictions left today</p>}
          <div className="mt-3 grid gap-1.5">
            {u.admin && <a role="menuitem" href="/admin" className="flex h-9 items-center gap-2 rounded-lg px-2 font-semibold text-blue-ink hover:bg-surface-2"><ShieldIcon size={15} />Admin dashboard</a>}
            <a role="menuitem" href="/account" className="flex h-9 items-center gap-2 rounded-lg px-2 text-ink-2 hover:bg-surface-2 hover:text-ink"><UserIcon size={15} />My account</a>
            {!ent.paid && <button role="menuitem" onClick={() => { setOpen(false); scrollToId("pricing"); }} className="flex h-9 items-center gap-2 rounded-lg px-2 text-left text-gold-ink hover:bg-surface-2"><CrownIcon size={15} />Upgrade</button>}
            <button role="menuitem" onClick={async () => { setOpen(false); await logOut(); }} className="flex h-9 items-center gap-2 rounded-lg px-2 text-left text-ink-2 hover:bg-surface-2 hover:text-ink"><LogOutIcon size={15} />Log out</button>
          </div>
        </div>
      )}
    </div>
  );
}

function DrawerAccount({ open, onGo }: { open: boolean; onGo: (id: string) => void }) {
  const ent = useEntitlements();
  const tab = open ? 0 : -1;
  return (
    <>
      {ent.user ? (
        <>
          <p className="px-1 text-sm text-muted">Logged in as <b className="text-ink">{ent.user.username}</b> · {ent.paid ? (ent.isTop ? "Premium" : "Pro") : "Free"}</p>
          {ent.user.admin && <a tabIndex={tab} href="/admin" className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-blue/40 bg-blue/10 font-semibold text-blue-ink"><ShieldIcon size={16} />Admin dashboard</a>}
          <a tabIndex={tab} href="/account" className="flex h-12 w-full items-center justify-center rounded-xl border border-line-strong font-semibold">My account</a>
          <button tabIndex={tab} onClick={() => void logOut()} className="h-12 w-full rounded-xl text-sm font-semibold text-muted">Log out</button>
        </>
      ) : (
        <a tabIndex={tab} href="/login" className="flex h-12 w-full items-center justify-center rounded-xl border border-line-strong font-semibold">Log in or sign up</a>
      )}
      {!ent.paid && <button tabIndex={tab} onClick={() => onGo("pricing")} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F8DC8A] via-[#F2C14E] to-[#D79A1D] font-bold text-[#2A1C00]"><CrownIcon size={16} /> Upgrade</button>}
    </>
  );
}

const LINKS: { id: string; label: string; drawerOnly?: boolean }[] = [
  { id: "home", label: "Home" },
  { id: "sports", label: "Sports" },
  { id: "predictions", label: "Predictions" },
  { id: "news", label: "News" },
  { id: "insights", label: "Insights", drawerOnly: true },
  { id: "simulator", label: "Aviator" },
  { id: "pricing", label: "Pricing" },
  { id: "about", label: "About" },
  { id: "contact", label: "Contact" },
];

function useTheme() {
  const theme = useSyncExternalStore(
    (cb) => { const mo = new MutationObserver(cb); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); return () => mo.disconnect(); },
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
    () => "dark",
  );
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("pa-theme", next); } catch {}
  };
  return [theme, toggle] as const;
}

export function Navbar() {
  const { now, setSport, setQuery, setDay } = useApp();
  const hydrated = useHydrated();
  const [term, setTerm] = useState("");
  const [active, setActive] = useState("home");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const sections = LINKS.map((l) => document.getElementById(l.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (vis) setActive(vis.target.id);
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: [0, 0.25, 0.5] },
    );
    sections.forEach((s) => io.observe(s));
    return () => { window.removeEventListener("scroll", onScroll); io.disconnect(); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); setSearch(false); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (search) searchRef.current?.focus(); }, [search]);
  useEffect(() => { document.body.style.overflow = open || search ? "hidden" : ""; }, [open, search]);

  const go = (id: string) => { setOpen(false); scrollToId(id); };
  const index = useSearchIndex(now, hydrated && search);
  const t = term.trim().toLowerCase();
  const hits = t ? index.filter((h) => h.label.toLowerCase().includes(t)).slice(0, 8) : [];
  const pickHit = (h: Hit) => {
    setSport(h.sport);
    setDay(0);
    setQuery(h.label);
    setSearch(false);
    setTerm("");
    setTimeout(() => scrollToId("predictions"), 50);
  };

  return (
    <>
      <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${scrolled ? "border-b border-line bg-bg/75 backdrop-blur-xl" : "bg-transparent"}`}>
        <nav className="mx-auto flex h-[68px] max-w-[1440px] items-center gap-4 px-4 sm:px-6 lg:px-8" aria-label="Main">
          <a href="#home" onClick={(e) => { e.preventDefault(); go("home"); }} aria-label="PredictArena home" className="shrink-0">
            <Logo />
          </a>

          <ul className="ml-4 hidden items-center gap-0.5 xl:flex">
            {LINKS.filter((l) => !l.drawerOnly).map((l) => (
              <li key={l.id}>
                <a
                  href={`#${l.id}`}
                  onClick={(e) => { e.preventDefault(); go(l.id); }}
                  aria-current={active === l.id ? "location" : undefined}
                  className={`relative rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active === l.id ? "text-ink" : "text-muted hover:text-ink"}`}
                >
                  {l.label}
                  <span className={`absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-green transition-transform duration-300 ${active === l.id ? "scale-x-100" : "scale-x-0"}`} />
                </a>
              </li>
            ))}
          </ul>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <button onClick={() => setSearch(true)} className="grid h-10 w-10 place-items-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink" aria-label="Search fixtures, teams and leagues">
              <SearchIcon size={19} />
            </button>
            <button onClick={toggleTheme} className="grid h-10 w-10 place-items-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
              {theme === "dark" ? <SunIcon size={19} /> : <MoonIcon size={19} />}
            </button>
            <AccountMenu />
            <button onClick={() => setOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl text-ink hover:bg-surface-2 xl:hidden" aria-label="Open menu" aria-expanded={open} aria-controls="mobile-drawer">
              <MenuIcon />
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile drawer */}
      <div className={`fixed inset-0 z-[60] xl:hidden ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
        <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity ${open ? "opacity-100" : "opacity-0"}`} onClick={() => setOpen(false)} />
        <aside id="mobile-drawer" role="dialog" aria-modal="true" aria-label="Menu" className={`absolute inset-y-0 right-0 flex w-[min(86vw,340px)] flex-col border-l border-line bg-bg p-5 transition-transform duration-300 ${open ? "translate-x-0" : "translate-x-full"}`}>
          <div className="flex items-center justify-between">
            <Logo size={28} />
            <button onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-surface-2" aria-label="Close menu" tabIndex={open ? 0 : -1}><CloseIcon /></button>
          </div>
          <ul className="mt-8 space-y-1">
            {LINKS.map((l) => (
              <li key={l.id}>
                <a href={`#${l.id}`} tabIndex={open ? 0 : -1} onClick={(e) => { e.preventDefault(); go(l.id); }} className={`flex items-center justify-between rounded-xl px-4 py-3 text-base font-medium ${active === l.id ? "bg-surface text-ink ring-1 ring-line" : "text-muted"}`}>
                  {l.label}
                  {active === l.id && <span className="h-1.5 w-1.5 rounded-full bg-green" />}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-auto space-y-2.5">
            <DrawerAccount open={open} onGo={go} />
          </div>
        </aside>
      </div>

      {/* Search overlay: today's teams, players, tournaments and competitions across all sports */}
      {search && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 px-4 pt-[14vh] backdrop-blur-sm" onClick={() => setSearch(false)}>
          <div role="dialog" aria-modal="true" aria-label="Search" className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <form className="flex items-center gap-3 border-b border-line px-4" onSubmit={(e) => { e.preventDefault(); if (hits[0]) pickHit(hits[0]); }}>
              <SearchIcon className="text-muted" />
              <input ref={searchRef} value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search teams, players, leagues…" className="h-14 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted focus-visible:outline-none" aria-label="Search" aria-controls="search-results" />
              <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted">Esc</kbd>
            </form>
            <div className="max-h-[50vh] overflow-y-auto p-2 text-sm">
              {term.trim() ? (
                hits.length ? (
                  <ul id="search-results" role="listbox" aria-label="Results">
                    {hits.map((h) => (
                      <li key={`${h.sport}-${h.label}`} role="option" aria-selected={false}>
                        <button onClick={() => pickHit(h)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface-2 focus:bg-surface-2">
                          <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ color: SPORT_VAR[h.sport], background: `color-mix(in oklab, ${SPORT_VAR[h.sport]} 15%, transparent)` }}><SportGlyph sport={h.sport} size={17} /></span>
                          <span className="min-w-0 flex-1 truncate font-medium text-ink">{h.label}</span>
                          <span className="text-xs text-muted">{h.kind}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="p-4 text-muted">No teams, players or competitions match &ldquo;{term.trim()}&rdquo; today.</p>
              ) : (
                <div className="p-2 text-muted">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider">Popular</p>
                  <div className="flex flex-wrap gap-2">
                    {["Premier League", "NBA", "ATP Tour", "PGA Tour", "Arsenal", "Real Madrid", "Celtics"].map((s) => (
                      <button key={s} onClick={() => setTerm(s)} className="rounded-lg bg-surface-2 px-3 py-1.5 text-ink-2 hover:text-ink">{s}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
