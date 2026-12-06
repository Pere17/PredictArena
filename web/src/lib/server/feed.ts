import "server-only";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { PublicFeed, RawFeed, RawPrediction } from "@/data/feed-types";
import { env } from "./env";

/**
 * Reads the feed written by the Python job twice a day. On a computer that runs the job it
 * is web/data/feed.json; on Vercel it is downloaded (server-side, with the service key) from
 * the private Supabase Storage bucket the GitHub Actions job uploads to. The file holds
 * every prediction, so only `publicFeed()` — with upcoming predictions removed — is ever
 * sent to a browser; single predictions go out through /api/predictions after the
 * visitor's plan is checked.
 */
const FILE = path.join(/* turbopackIgnore: true */ process.cwd(), "data", "feed.json");
const REMOTE_TTL = 5 * 60_000; // the job runs a few times a day; 5 minutes is plenty fresh
let cache: { mtime: number; feed: RawFeed } | null = null;
let remote: { at: number; feed: RawFeed } | null = null;

export async function readFeed(): Promise<RawFeed | null> {
  try {
    const s = await stat(FILE);
    if (!cache || cache.mtime !== s.mtimeMs) cache = { mtime: s.mtimeMs, feed: JSON.parse(await readFile(FILE, "utf-8")) as RawFeed };
    return cache.feed;
  } catch {
    return readRemoteFeed(); // no local file (Vercel): the bucket, else sample data
  }
}

async function readRemoteFeed(): Promise<RawFeed | null> {
  if (remote && Date.now() - remote.at < REMOTE_TTL) return remote.feed;
  const r = await storageGet("web/data/feed.json");
  if (!r) return remote?.feed ?? null; // keep the last good copy if the bucket is unreachable
  const feed = JSON.parse(await r.text()) as RawFeed;
  // Crests are not in the deployment either: serve them from the bucket through /crest.
  const swap = (m: Record<string, string> = {}) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.replace(/^\/logos\//, "/crest/")]));
  if (feed.logos) feed.logos = { football: swap(feed.logos.football), nba: swap(feed.logos.nba), leagues: swap(feed.logos.leagues) };
  remote = { at: Date.now(), feed };
  return feed;
}

/** GET an object from the private bucket with the service key (server only). Null if missing or not configured. */
export async function storageGet(objectPath: string): Promise<Response | null> {
  const url = env("SUPABASE_URL").replace(/\/+$/, ""), key = env("SUPABASE_SERVICE_KEY");
  if (!url || !key) return null;
  try {
    const r = await fetch(`${url}/storage/v1/object/${BUCKET}/${objectPath}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(20_000),
    });
    return r.ok ? r : null;
  } catch {
    return null;
  }
}
export const BUCKET = "predictarena-data";

const FINISHED = new Set(["FINISHED", "AWARDED"]);
export const isFinishedFootball = (status: string) => FINISHED.has(status);

/** Finished fixtures keep their prediction public: that is the honest track record. */
export function isPublic(id: string, feed: RawFeed, featuredId: string | null): boolean {
  if (id === featuredId) return true;
  if (id.startsWith("fb-")) return isFinishedFootball(feed.football.fixtures.find((f) => f.id === id)?.status ?? "");
  return feed.nba.games.find((g) => g.id === id)?.status === "final";
}

const maxP = (p: { pHome: number; pDraw?: number; pAway?: number }) => Math.max(p.pHome, p.pDraw ?? 0, p.pAway ?? 1 - p.pHome);

/** Featured (shown free on the home page): the next Premier League fixture, else the next fixture. */
function featured(feed: RawFeed, now: number): string | null {
  const up = feed.football.fixtures.filter((f) => f.prediction && !isFinishedFootball(f.status) && Date.parse(f.kickoff) > now);
  return (up.find((f) => f.league === "premier_league") ?? up[0])?.id ?? null;
}

/** Tip of the Day (Premium): the most confident prediction starting in the next 36 hours. */
function tip(feed: RawFeed, now: number, exclude: string | null): string | null {
  const soon = (iso: string) => { const t = Date.parse(iso); return t > now && t < now + 36 * 3600e3; };
  const cands: { id: string; p: number }[] = [
    ...feed.football.fixtures.filter((f) => f.prediction && soon(f.kickoff) && !isFinishedFootball(f.status)).map((f) => ({ id: f.id, p: maxP(f.prediction!) })),
    ...feed.nba.games.filter((g) => g.prediction && g.status === "scheduled" && soon(g.tipoff)).map((g) => ({ id: g.id, p: maxP(g.prediction!) })),
  ].filter((c) => c.id !== exclude);
  return cands.sort((a, b) => b.p - a.p)[0]?.id ?? null;
}

export async function publicFeed(): Promise<PublicFeed | null> {
  const feed = await readFeed();
  if (!feed) return null;
  const now = Date.now();
  const featuredId = featured(feed, now);
  // Only the window the site shows (3 days back, 5 ahead): keeps the page light.
  const inWindow = (iso: string) => { const t = Date.parse(iso); return t > now - 4 * 864e5 && t < now + 6 * 864e5; };
  return {
    ...feed,
    accuracy: [], // Premium only: served by /api/accuracy after the plan check
    featuredId,
    tipId: tip(feed, now, featuredId),
    football: {
      ...feed.football,
      fixtures: feed.football.fixtures.filter((f) => inWindow(f.kickoff)).map((f) => isPublic(f.id, feed, featuredId) || !f.prediction ? f : { ...f, prediction: null, gated: true }),
    },
    nba: {
      ...feed.nba,
      games: feed.nba.games.filter((g) => inWindow(g.tipoff)).map((g) => isPublic(g.id, feed, featuredId) || !g.prediction ? g : { ...g, prediction: null, gated: true }),
    },
  };
}

export async function predictionFor(id: string): Promise<RawPrediction | null> {
  const feed = await readFeed();
  if (!feed) return null;
  if (id.startsWith("fb-")) {
    const p = feed.football.fixtures.find((f) => f.id === id)?.prediction;
    return p ? { sport: "football", p } : null;
  }
  const p = feed.nba.games.find((g) => g.id === id)?.prediction;
  return p ? { sport: "basketball", p } : null;
}

/** Ids of every gated (upcoming) prediction, for Premium members' bulk load. */
export async function allPredictions(): Promise<Record<string, RawPrediction>> {
  const feed = await readFeed();
  const out: Record<string, RawPrediction> = {};
  if (!feed) return out;
  for (const f of feed.football.fixtures) if (f.prediction) out[f.id] = { sport: "football", p: f.prediction };
  for (const g of feed.nba.games) if (g.prediction) out[g.id] = { sport: "basketball", p: g.prediction };
  return out;
}
