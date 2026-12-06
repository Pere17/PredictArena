import "server-only";
import { readFeed, isFinishedFootball } from "./feed";
import { getSession } from "./session";
import { AuthError, myStatus, rpc, type Tokens } from "./supabase";

/**
 * Admin data, read through the database's own admin functions (supabase/admin.sql) with the
 * admin's log-in: each function checks inside the database that the caller is an admin,
 * and every change is written to admin_log in the same step. No secret key involved.
 */
export interface AdminUser { username: string; is_premium: boolean; is_admin: boolean; predictions_today: number; predictions_total: number; created_at: string }
export interface AdminPayment { reference: string; username: string; amount_kobo: number; currency: string; status: string; created_at: string; verified_at: string | null }
export interface AdminAction { created_at: string; admin_username: string; action: string; target_username: string }

/** The current admin's session, or an error for anyone else (checked here and again in the database). */
export async function requireAdmin(): Promise<{ t: Tokens; username: string }> {
  const t = await getSession();
  if (!t) throw new AuthError("Please log in.", 401);
  const s = await myStatus(t);
  if (!s.admin) throw new AuthError("Admins only.", 403);
  return { t, username: s.username };
}

export const listUsers = (t: Tokens) => rpc<AdminUser[]>(t, "admin_list_users");
export const listPayments = (t: Tokens) => rpc<AdminPayment[]>(t, "admin_payments");
export const listActions = (t: Tokens) => rpc<AdminAction[]>(t, "admin_actions");
export const setPremium = (t: Tokens, target: string, premium: boolean) => rpc<null>(t, "admin_set_premium", { target, premium });
export const resetCounter = (t: Tokens, target: string) => rpc<null>(t, "admin_reset_counter", { target });

/** What the site is serving: freshness of the data, counts, and results that should be in by now. */
export async function dataHealth() {
  const feed = await readFeed();
  if (!feed) return null;
  const now = Date.now();
  const fx = feed.football.fixtures;
  // A game that kicked off more than 3 hours ago should have its result.
  const missing = fx.filter((f) => Date.parse(f.kickoff) < now - 3 * 3600e3 && Date.parse(f.kickoff) > now - 7 * 864e5 && !(isFinishedFootball(f.status) && f.score))
    .map((f) => ({ id: f.id, match: `${f.home} v ${f.away}`, kickoff: f.kickoff, status: f.status }));
  const nbaMissing = feed.nba.games.filter((g) => Date.parse(g.tipoff) < now - 4 * 3600e3 && Date.parse(g.tipoff) > now - 7 * 864e5 && g.status !== "final").length;
  return {
    generatedAt: feed.generatedAt,
    football: { fixtures: fx.length, predicted: fx.filter((f) => f.prediction).length, upcoming: fx.filter((f) => Date.parse(f.kickoff) > now).length, leagues: Object.keys(feed.football.leagues).length },
    nba: { games: feed.nba.games.length, predicted: feed.nba.games.filter((g) => g.prediction).length },
    news: feed.news?.length ?? 0,
    missing, nbaMissing,
    accuracy: feed.accuracy,
  };
}
