import "server-only";
import { env } from "./env";

/**
 * Supabase access, server side only — the same flow as src/accounts/auth.py in the
 * Python app, so both apps share one set of accounts (public.profiles).
 *
 * Visitors only type a username and password. Supabase Auth needs an email, so each
 * account uses a made-up address <username>@users.predictarena.local (never mailed).
 * Every request to Supabase comes from this server, never from the visitor's browser.
 */

export const EMAIL_DOMAIN = "users.predictarena.local";
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const MIN_PASSWORD = 8;
const TIMEOUT_MS = 20_000;

export class AuthError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

function config() {
  const url = env("SUPABASE_URL").replace(/\/+$/, "");
  const anon = env("SUPABASE_ANON_KEY");
  const secret = env("SUPABASE_SERVICE_KEY");
  if (!url || !anon) throw new AuthError("Accounts are not available right now.", 503);
  return { url, anon, secret };
}

export const isConfigured = () => { try { config(); return true; } catch { return false; } };

async function call(input: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new AuthError("Could not reach the account server. Try again in a moment.", 503);
  }
}

export interface Tokens { userId: string; username: string; accessToken: string; refreshToken: string; expiresAt: number }

interface TokenResponse { access_token: string; refresh_token: string; expires_in?: number; user: { id: string; email: string; user_metadata?: { username?: string } } }

function tokensFrom(d: TokenResponse): Tokens {
  return {
    userId: d.user.id,
    username: d.user.user_metadata?.username ?? d.user.email.split("@")[0],
    accessToken: d.access_token,
    refreshToken: d.refresh_token,
    expiresAt: Math.floor(Date.now() / 1000) + Number(d.expires_in ?? 3600),
  };
}

export const cleanUsername = (u: string) => u.trim().toLowerCase();
const emailFor = (u: string) => `${u}@${EMAIL_DOMAIN}`;

export function validate(username: string, password: string) {
  if (!USERNAME_RE.test(username)) throw new AuthError("Username: 3 to 20 characters, only letters, numbers and _.");
  if (password.length < MIN_PASSWORD) throw new AuthError(`Password: at least ${MIN_PASSWORD} characters.`);
}

export async function logIn(rawUsername: string, password: string): Promise<Tokens> {
  const username = cleanUsername(rawUsername);
  const { url, anon } = config();
  const r = await call(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: anon, "Content-Type": "application/json" },
    body: JSON.stringify({ email: emailFor(username), password }),
  });
  if (r.status === 400 || r.status === 401) throw new AuthError("Wrong username or password.", 401);
  if (!r.ok) throw new AuthError("Log-in failed. Try again in a moment.", 502);
  return tokensFrom(await r.json());
}

/** Create the account already confirmed (secret key, server only), then log it in. */
export async function signUp(rawUsername: string, password: string): Promise<Tokens> {
  const username = cleanUsername(rawUsername);
  validate(username, password);
  const { url, secret } = config();
  if (!secret) throw new AuthError("Sign-up is not available right now.", 503);
  const r = await call(`${url}/auth/v1/admin/users`, {
    method: "POST", headers: { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email: emailFor(username), password, email_confirm: true, user_metadata: { username } }),
  });
  const text = await r.text();
  if (r.status === 422 || text.toLowerCase().includes("already")) throw new AuthError("That username is taken. Try another one.", 409);
  if (!r.ok) throw new AuthError("Sign-up failed. Try again in a moment.", 502);
  return logIn(username, password);
}

export async function refresh(t: Tokens): Promise<Tokens> {
  const { url, anon } = config();
  const r = await call(`${url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST", headers: { apikey: anon, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: t.refreshToken }),
  });
  if (!r.ok) throw new AuthError("Your session expired. Please log in again.", 401);
  return tokensFrom(await r.json());
}

export async function logOut(t: Tokens) {
  const { url, anon } = config();
  try { await call(`${url}/auth/v1/logout`, { method: "POST", headers: { apikey: anon, Authorization: `Bearer ${t.accessToken}` } }); } catch { /* local log-out is enough */ }
}

/** Database function as the logged-in user (their own token: the database knows who asks). */
export async function rpc<T>(t: Tokens, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { url, anon } = config();
  const r = await call(`${url}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { apikey: anon, Authorization: `Bearer ${t.accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  if (r.status === 401) throw new AuthError("Your session expired. Please log in again.", 401);
  // The admin functions check inside the database and raise 42501 for anyone else.
  if (r.status === 403 || (r.status === 400 && (await r.clone().text()).includes("admins only"))) throw new AuthError("Admins only.", 403);
  if (r.status === 400 && (await r.clone().text()).includes("no such user")) throw new AuthError("No member with that username.", 404);
  if (!r.ok) throw new AuthError("Could not check your account. Please log in again.", 502);
  return r.json() as Promise<T>;
}

export interface Status { username: string; premium: boolean; admin: boolean; limit: number; used: number }
export interface UseResult { allowed: boolean; used: number; limit: number; premium: boolean }

export const myStatus = (t: Tokens) => rpc<Status>(t, "my_status");
/** Counts one prediction; the limit is enforced inside the database. */
export const spendPrediction = (t: Tokens) => rpc<UseResult>(t, "use_prediction");

/* ---------------- service-key table access (bypasses RLS: trusted jobs only) ---------------- */

function serviceHeaders(extra: Record<string, string> = {}) {
  const { secret } = config();
  if (!secret) throw new AuthError("Payments are not available right now.", 503);
  return { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json", ...extra };
}

export async function select<T>(table: string, query: string): Promise<T[]> {
  const { url } = config();
  const r = await call(`${url}/rest/v1/${table}?${query}`, { headers: serviceHeaders() });
  if (!r.ok) throw new AuthError("The account database is not reachable right now.", 502);
  return r.json() as Promise<T[]>;
}

export async function insert(table: string, row: Record<string, unknown>) {
  const { url } = config();
  const r = await call(`${url}/rest/v1/${table}`, { method: "POST", headers: serviceHeaders({ Prefer: "return=minimal" }), body: JSON.stringify(row) });
  if (!r.ok) throw new AuthError("The account database is not reachable right now.", 502);
}

export async function update(table: string, filter: string, changes: Record<string, unknown>) {
  const { url } = config();
  const r = await call(`${url}/rest/v1/${table}?${filter}`, { method: "PATCH", headers: serviceHeaders({ Prefer: "return=minimal" }), body: JSON.stringify(changes) });
  if (!r.ok) throw new AuthError("The account database is not reachable right now.", 502);
}

/* ---------------- preferences (the member's own Supabase user metadata) ---------------- */

/** A favourite team: football team key (as in the feed) or NBA team name. */
export interface Favourite { sport: "football" | "basketball"; key: string }
export interface Prefs { favourite: Favourite | null; favouriteAsked: boolean }

const asFavourite = (v: unknown): Favourite | null => {
  const f = v as Partial<Favourite> | null;
  return f && (f.sport === "football" || f.sport === "basketball") && typeof f.key === "string" && f.key ? { sport: f.sport, key: f.key } : null;
};

/** Read with the member's own token: no secret key involved. */
export async function getPrefs(t: Tokens): Promise<Prefs> {
  const { url, anon } = config();
  const r = await call(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${t.accessToken}` } });
  if (r.status === 401) throw new AuthError("Your session expired. Please log in again.", 401);
  if (!r.ok) throw new AuthError("Could not load your preferences.", 502);
  const meta = ((await r.json()) as { user_metadata?: Record<string, unknown> }).user_metadata ?? {};
  return { favourite: asFavourite(meta.favourite_team), favouriteAsked: meta.favourite_asked === true };
}

/** Supabase merges these keys into the member's metadata (username and the rest are kept). */
export async function savePrefs(t: Tokens, favourite: Favourite | null) {
  const { url, anon } = config();
  const r = await call(`${url}/auth/v1/user`, {
    method: "PUT", headers: { apikey: anon, Authorization: `Bearer ${t.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ data: { favourite_team: favourite, favourite_asked: true } }),
  });
  if (r.status === 401) throw new AuthError("Your session expired. Please log in again.", 401);
  if (!r.ok) throw new AuthError("Could not save your team. Try again in a moment.", 502);
}
