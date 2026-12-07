import "server-only";
import { cacheLife } from "next/cache";
import type { PublicFeed } from "@/data/feed-types";
import { publicFeed } from "./feed";

/**
 * The browser-safe feed, cached for a few minutes (the update job refreshes it every 3 hours).
 * `expire` is short on purpose: a page nobody has opened for 30 minutes is rebuilt before it
 * is shown, so the first visitor after a quiet spell never sees yesterday's results.
 */
export async function getPublicFeed(): Promise<PublicFeed | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 1800 });
  return publicFeed();
}
