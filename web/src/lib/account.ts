"use client";

import { useSyncExternalStore } from "react";
import type { RawPrediction } from "@/data/feed-types";
import type { Billing, PlanId } from "@/components/AppState";

/**
 * The visitor's account as the server sees it (Supabase, shared with the Python app),
 * plus the predictions the server has released to them. Loaded once per page view.
 */
export interface User {
  username: string; premium: boolean; admin: boolean; plan: PlanId; billing: Billing;
  since: string | null; until: string | null; used: number; limit: number; unlocked: string[];
  /** Favourite team (football team key or NBA team name); `favouriteAsked` once picked or skipped. */
  favourite: Favourite | null; favouriteAsked: boolean;
}
export interface Favourite { sport: "football" | "basketball"; key: string }
export interface AccountState {
  status: "loading" | "guest" | "user" | "offline";
  user: User | null;
  predictions: Record<string, RawPrediction>;
  pending: string[];
}

const LOADING: AccountState = { status: "loading", user: null, predictions: {}, pending: [] };
let state: AccountState = LOADING;
let started = false;
const listeners = new Set<() => void>();
const set = (patch: Partial<AccountState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };

async function getJson<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const r = await fetch(url, { cache: "no-store", credentials: "same-origin", ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  return { ok: r.ok, status: r.status, data: (await r.json().catch(() => ({}))) as T };
}

export async function refreshAccount() {
  try {
    const me = await getJson<{ user: User | null }>("/api/auth/me");
    if (!me.data.user) { set({ status: "guest", user: null, predictions: {}, pending: [] }); return; }
    set({ status: "user", user: me.data.user });
    const p = await getJson<{ predictions: Record<string, RawPrediction> }>("/api/predictions");
    if (p.ok) set({ predictions: p.data.predictions ?? {} });
  } catch {
    set({ status: "offline", user: null });
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!started) { started = true; void refreshAccount(); }
  return () => { listeners.delete(cb); };
}

export function useAccount(): AccountState {
  return useSyncExternalStore(subscribe, () => state, () => LOADING);
}

export type UnlockOutcome = "ok" | "login" | "sport" | "limit" | "error";

/** Ask the server for one prediction (uses one free prediction on the free plan). */
export async function unlock(id: string): Promise<UnlockOutcome> {
  if (state.predictions[id] || state.pending.includes(id)) return "ok";
  set({ pending: [...state.pending, id] });
  try {
    const r = await getJson<{ prediction?: RawPrediction; reason?: UnlockOutcome; used?: number; limit?: number }>(`/api/predictions/${encodeURIComponent(id)}`, { method: "POST", body: "{}" });
    const pending = state.pending.filter((x) => x !== id);
    if (r.ok && r.data.prediction) {
      const user = state.user ? { ...state.user, used: r.data.used ?? state.user.used, limit: r.data.limit ?? state.user.limit, unlocked: [...state.user.unlocked, id] } : state.user;
      set({ pending, predictions: { ...state.predictions, [id]: r.data.prediction }, user });
      return "ok";
    }
    if (r.status === 401) { set({ pending, status: "guest", user: null }); return "login"; }
    if (r.data.reason === "limit" && state.user) { set({ pending, user: { ...state.user, used: r.data.used ?? state.user.limit, limit: r.data.limit ?? state.user.limit } }); return "limit"; }
    set({ pending });
    return r.data.reason ?? "error";
  } catch {
    set({ pending: state.pending.filter((x) => x !== id) });
    return "error";
  }
}

export async function logIn(mode: "login" | "signup", username: string, password: string): Promise<string | null> {
  const r = await getJson<{ error?: string }>(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify({ username, password }) });
  if (!r.ok) return r.data.error ?? "Something went wrong. Please try again.";
  await refreshAccount();
  return null;
}

export async function logOut() {
  await getJson("/api/auth/logout", { method: "POST", body: "{}" }).catch(() => null);
  set({ status: "guest", user: null, predictions: {}, pending: [] });
}

/** Save (or, with null, skip / clear) the favourite team. Returns an error message or null. */
export async function saveFavourite(team: Favourite | null): Promise<string | null> {
  try {
    const r = await getJson<{ error?: string; favourite?: Favourite | null }>("/api/account/favourite", { method: "POST", body: JSON.stringify({ team }) });
    if (r.status === 401) { set({ status: "guest", user: null }); return "Please log in again."; }
    if (!r.ok) return r.data.error ?? "Could not save your team. Try again in a moment.";
    if (state.user) set({ user: { ...state.user, favourite: r.data.favourite ?? null, favouriteAsked: true } });
    return null;
  } catch {
    return "Could not save your team. Check your connection and try again.";
  }
}
