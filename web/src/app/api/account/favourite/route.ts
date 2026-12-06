import { readFeed } from "@/lib/server/feed";
import { body, handle, json, sameOrigin } from "@/lib/server/http";
import { getSession } from "@/lib/server/session";
import { savePrefs, type Favourite } from "@/lib/server/supabase";

/**
 * Save the member's favourite team, or `{ team: null }` to skip / clear it.
 * Only teams the site covers (league tables and NBA standings in the feed) are accepted.
 */
export async function POST(req: Request) {
  return handle(async () => {
    if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
    const t = await getSession();
    if (!t) return json({ error: "Please log in again." }, 401);
    const { team } = await body<{ team: Partial<Favourite> | null }>(req);
    let fav: Favourite | null = null;
    if (team) {
      const feed = await readFeed();
      const key = typeof team.key === "string" ? team.key : "";
      const known = team.sport === "football"
        ? Object.values(feed?.football.leagues ?? {}).some((l) => l.table.some((r) => r.key === key))
        : team.sport === "basketball" ? (feed?.nba.standings ?? []).some((r) => r.team === key) : false;
      if (!known) return json({ error: "Pick a team from the list." }, 400);
      fav = { sport: team.sport as Favourite["sport"], key };
    }
    await savePrefs(t, fav);
    return json({ ok: true, favourite: fav });
  });
}
