import "server-only";
import { cacheLife } from "next/cache";
import type { PublicFeed } from "@/data/feed-types";
import { publicFeed } from "./feed";

/** The browser-safe feed, cached for a few minutes (the Python job refreshes it twice a day). */
export async function getPublicFeed(): Promise<PublicFeed | null> {
  "use cache";
  cacheLife("minutes");
  return publicFeed();
}
