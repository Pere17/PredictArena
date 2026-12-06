import "server-only";
import { env } from "./env";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { AuthError, refresh, type Tokens } from "./supabase";

/**
 * The log-in lives in an httpOnly cookie (JavaScript in the page cannot read it),
 * signed so it cannot be edited. Tokens are refreshed shortly before they expire.
 */
const SESSION = "pa_session";
const UNLOCKED = "pa_unlocked";
const MAX_AGE = 60 * 60 * 24 * 30;

function key(): Buffer {
  const base = env("SESSION_SECRET") || env("SUPABASE_SERVICE_KEY") || "";
  if (!base) throw new AuthError("Accounts are not available right now.", 503);
  return createHash("sha256").update(`predictarena-web:${base}`).digest();
}

function seal(value: unknown): string {
  const body = Buffer.from(JSON.stringify(value)).toString("base64url");
  const sig = createHmac("sha256", key()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function unseal<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig) return null;
  const want = createHmac("sha256", key()).update(body).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString()) as T; } catch { return null; }
}

/** Secure (https-only) cookies everywhere except plain-http localhost during development. */
async function cookieOpts(maxAge = MAX_AGE) {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(":")[0];
  const https = (h.get("x-forwarded-proto") ?? "").startsWith("https") || !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  return { httpOnly: true, sameSite: "lax" as const, secure: https, path: "/", maxAge };
}

export async function saveSession(t: Tokens) {
  (await cookies()).set(SESSION, seal(t), await cookieOpts());
}

export async function clearSession() {
  const c = await cookies();
  c.delete(SESSION);
  c.delete(UNLOCKED);
}

/** The current log-in, refreshed if it is about to expire. Only call from route handlers
 *  (they may write cookies). Returns null when logged out or the log-in has lapsed. */
export async function getSession(): Promise<Tokens | null> {
  const t = unseal<Tokens>((await cookies()).get(SESSION)?.value);
  if (!t) return null;
  if (Date.now() / 1000 < t.expiresAt - 60) return t;
  try {
    const fresh = await refresh(t);
    await saveSession(fresh);
    return fresh;
  } catch {
    await clearSession();
    return null;
  }
}

/* Predictions a free member opened today: opening one again is free (like the Python app). */
interface Unlocked { uid: string; day: string; ids: string[] }
export const utcDay = () => new Date().toISOString().slice(0, 10);

export async function unlockedToday(uid: string): Promise<string[]> {
  const u = unseal<Unlocked>((await cookies()).get(UNLOCKED)?.value);
  return u && u.uid === uid && u.day === utcDay() ? u.ids : [];
}

export async function rememberUnlocked(uid: string, id: string) {
  const ids = await unlockedToday(uid);
  if (ids.includes(id)) return;
  (await cookies()).set(UNLOCKED, seal({ uid, day: utcDay(), ids: [...ids, id].slice(-50) }), await cookieOpts(60 * 60 * 36));
}
