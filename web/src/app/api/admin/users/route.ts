import { requireAdmin, resetCounter, setPremium } from "@/lib/server/admin";
import { body, handle, json, sameOrigin } from "@/lib/server/http";

/** Member actions: { action: "premium" | "free" | "reset", username }. Logged by the database. */
export async function POST(req: Request) {
  return handle(async () => {
    if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
    const { t, username: me } = await requireAdmin();
    const { action, username } = await body<{ action: string; username: string }>(req);
    const target = String(username ?? "").trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(target)) return json({ error: "No member with that username." }, 400);
    if (action === "free" && target === me) return json({ error: "You can't remove your own Premium here." }, 400);
    if (action === "premium" || action === "free") await setPremium(t, target, action === "premium");
    else if (action === "reset") await resetCounter(t, target);
    else return json({ error: "Unknown action." }, 400);
    return json({ ok: true });
  });
}
