import { body, handle, json, sameOrigin } from "@/lib/server/http";
import { saveSession } from "@/lib/server/session";
import { signUp } from "@/lib/server/supabase";

export async function POST(req: Request) {
  return handle(async () => {
    if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
    const { username = "", password = "" } = await body<{ username: string; password: string }>(req);
    const t = await signUp(String(username), String(password));
    await saveSession(t);
    return json({ ok: true, username: t.username });
  });
}
