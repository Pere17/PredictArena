import { ACCURACY_30D } from "@/data/mock";
import { readFeed } from "@/lib/server/feed";
import { handle, json } from "@/lib/server/http";
import { getSession } from "@/lib/server/session";
import { myStatus } from "@/lib/server/supabase";

/** Model accuracy by sport: Premium, Pro and admin accounts only (left out of the public feed). */
export async function GET() {
  return handle(async () => {
    const t = await getSession();
    if (!t) return json({ error: "Please log in." }, 401);
    const s = await myStatus(t);
    if (!s.premium && !s.admin) return json({ error: "Model accuracy is for Pro and Premium members." }, 403);
    const feed = await readFeed();
    return json({ accuracy: feed ? feed.accuracy : ACCURACY_30D, live: !!feed });
  });
}
