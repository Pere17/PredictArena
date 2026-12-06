import { allPredictions } from "@/lib/server/feed";
import { handle, json } from "@/lib/server/http";
import { getSession, unlockedToday } from "@/lib/server/session";
import { myStatus } from "@/lib/server/supabase";

/** Every prediction this member may already see: all of them for Premium,
 *  otherwise the ones they opened today. */
export async function GET() {
  return handle(async () => {
    const t = await getSession();
    if (!t) return json({ predictions: {} });
    const [status, all] = await Promise.all([myStatus(t), allPredictions()]);
    if (status.premium) return json({ predictions: all });
    const ids = await unlockedToday(t.userId);
    return json({ predictions: Object.fromEntries(ids.filter((id) => all[id]).map((id) => [id, all[id]])) });
  });
}
