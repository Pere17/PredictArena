"use client";

import { createContext, useCallback, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import type { SportId } from "@/data/types";
import type { PublicFeed } from "@/data/feed-types";
import { DataProvider } from "./DataContext";

export type PlanId = "free" | "premium" | "pro";
export type Billing = "monthly" | "yearly";

interface AppState {
  now: Date;
  sport: SportId;
  setSport: (s: SportId) => void;
  /** Switch the Predictions Hub to a sport and scroll to it (used by Sports cards). */
  showSport: (s: SportId) => void;
  billing: Billing;
  setBilling: (b: Billing) => void;
  checkout: PlanId | null;
  openCheckout: (p: PlanId) => void;
  closeCheckout: () => void;
  /** Text filter for the Predictions Hub (set by the hub search box or the navbar search). */
  query: string;
  setQuery: (q: string) => void;
  /** Selected day in the hub, as an offset from today (-3..4). */
  day: number;
  setDay: (d: number) => void;
}

const Ctx = createContext<AppState | null>(null);

/* The viewer's clock, read once on the client. The server snapshot is a fixed placeholder:
   everything time-dependent is gated behind useHydrated(), so it is never rendered. */
const SERVER_NOW = new Date(0);
let clientNow: Date | null = null;
const noopSubscribe = () => () => {};
export function useNow() {
  return useSyncExternalStore(noopSubscribe, () => (clientNow ??= new Date()), () => SERVER_NOW);
}

export function AppStateProvider({ children, feed = null }: { children: ReactNode; feed?: PublicFeed | null }) {
  const now = useNow();
  const [sport, setSport] = useState<SportId>("football");
  const [billing, setBilling] = useState<Billing>("monthly");
  const [checkout, setCheckout] = useState<PlanId | null>(null);
  const [query, setQuery] = useState("");
  const [day, setDay] = useState(0);

  const showSport = useCallback((s: SportId) => {
    setSport(s);
    document.getElementById("predictions")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <Ctx.Provider value={{ now, sport, setSport, showSport, billing, setBilling, checkout, openCheckout: setCheckout, closeCheckout: () => setCheckout(null), query, setQuery, day, setDay }}>
      <DataProvider feed={feed}>{children}</DataProvider>
    </Ctx.Provider>
  );
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside AppStateProvider");
  return v;
}

/** Scroll to a home-page section; from another page, go to the home page at that section. */
/** Sections that phones see on their own page instead of the home page. */
const SECTION_PAGES: Record<string, string> = { simulator: "/aviator", insights: "/insights", about: "/about", why: "/about" };

export const scrollToId = (id: string) => {
  const el = document.getElementById(id);
  if (el && el.getClientRects().length > 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
  else if (SECTION_PAGES[id] && window.location.pathname !== SECTION_PAGES[id]) window.location.assign(SECTION_PAGES[id]);
  else window.location.assign(new URL(`/#${id}`, window.location.origin));
};
