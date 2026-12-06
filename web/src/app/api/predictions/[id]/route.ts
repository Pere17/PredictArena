import { predictionFor } from "@/lib/server/feed";
import { handle, json, sameOrigin } from "@/lib/server/http";
import { getSession, rememberUnlocked, unlockedToday } from "@/lib/server/session";
import { myStatus, spendPrediction } from "@/lib/server/supabase";

const FREE_SPORT = "football";

/**
 * Open one prediction. Premium: always. Free: football only, and each new fixture
 * uses one of the day's free predictions — counted inside the database (the same
 * counter as the Python app), so the limit cannot be skipped from the browser.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
    const { id } = await ctx.params;
    const pred = await predictionFor(id);
    if (!pred) return json({ error: "No prediction for this fixture." }, 404);

    const t = await getSession();
    if (!t) return json({ reason: "login" }, 401);

    const status = await myStatus(t);
    if (status.premium) return json({ prediction: pred, used: status.used, limit: status.limit, premium: true });
    if (pred.sport !== FREE_SPORT) return json({ reason: "sport" }, 403);

    if ((await unlockedToday(t.userId)).includes(id)) return json({ prediction: pred, used: status.used, limit: status.limit, premium: false });
    const r = await spendPrediction(t);
    if (!r.allowed) return json({ reason: "limit", used: r.used, limit: r.limit }, 403);
    await rememberUnlocked(t.userId, id);
    return json({ prediction: pred, used: r.used, limit: r.limit, premium: r.premium });
  });
}
