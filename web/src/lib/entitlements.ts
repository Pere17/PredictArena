"use client";

import { useCallback } from "react";
import { createPersisted } from "./persist";
import type { Fixture, MatchFixture, SportId } from "@/data/types";
import { withPrediction } from "@/data/live";
import { unlock, useAccount } from "./account";

/**
 * What the visitor may see. The plan and the daily free count come from the server
 * (Supabase, shared with the Python app); predictions for upcoming fixtures are only
 * sent to the browser once the server allows it. Favourites stay in this browser.
 */
export const FREE_LIMIT = 3;
export const FREE_SPORT: SportId = "football";

export const favouritesStore = createPersisted<string[]>("pa-favourite-leagues", ["epl", "nba"], (v) => Array.isArray(v));

/** login: needs an account · sport: Premium sport · limit: free predictions used up ·
 *  reveal: opening it uses one free prediction · loading: waiting for the server. */
export type LockReason = "login" | "sport" | "limit" | "reveal" | "loading" | null;

export function useEntitlements() {
  const acc = useAccount();
  const user = acc.user;
  const paid = !!user?.premium;
  const plan = paid ? user!.plan : "free";
  const limit = user?.limit ?? FREE_LIMIT;
  const left = user ? Math.max(0, limit - user.used) : FREE_LIMIT;

  /** Merge a released prediction into a locked live card. */
  const predictions = acc.predictions;
  const resolve = useCallback(<T extends Fixture>(f: T): T => {
    if (f.kind !== "match" || !(f as MatchFixture).gated) return f;
    const raw = predictions[f.id];
    return raw ? (withPrediction(f as MatchFixture, raw) as T) : f;
  }, [predictions]);

  const lockReason = (f: Fixture): LockReason => {
    const live = f.kind === "match" && f.source === "live";
    if (live) {
      if (!(f as MatchFixture).gated) return null;
      if (acc.pending.includes(f.id) || acc.status === "loading") return "loading";
      if (!user) return "login";
      if (paid) return "loading";
      if (f.sport !== FREE_SPORT) return "sport";
      return left > 0 ? "reveal" : "limit";
    }
    if (paid) return null;
    return f.sport === FREE_SPORT ? null : "sport";
  };

  /** Opening a card: on the free plan this uses one of the day's free predictions. */
  const registerView = (f: Fixture) => { if (lockReason(f) === "reveal") void unlock(f.id); };

  return { status: acc.status, user, paid, plan, isTop: plan === "premium", limit, left, lockReason, resolve, registerView };
}
