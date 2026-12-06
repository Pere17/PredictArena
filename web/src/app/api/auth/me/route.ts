import { accountInfo } from "@/lib/server/account";
import { handle, json } from "@/lib/server/http";
import { getSession, unlockedToday } from "@/lib/server/session";
import { getPrefs } from "@/lib/server/supabase";

/** Who is logged in, their plan and today's free-prediction count. */
export async function GET() {
  return handle(async () => {
    const t = await getSession();
    if (!t) return json({ user: null });
    // Preferences are a nice-to-have: if they cannot be read, carry on without asking again.
    const [info, prefs] = await Promise.all([accountInfo(t), getPrefs(t).catch(() => ({ favourite: null, favouriteAsked: true }))]);
    return json({ user: { ...info, ...prefs, unlocked: info.premium ? [] : await unlockedToday(t.userId) } });
  });
}
