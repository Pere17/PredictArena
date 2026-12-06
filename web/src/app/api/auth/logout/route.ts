import { handle, json, sameOrigin } from "@/lib/server/http";
import { clearSession, getSession } from "@/lib/server/session";
import { logOut } from "@/lib/server/supabase";

export async function POST(req: Request) {
  return handle(async () => {
    if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
    const t = await getSession();
    if (t) await logOut(t);
    await clearSession();
    return json({ ok: true });
  });
}
