import { handle, json, sameOrigin } from "@/lib/server/http";
import { verify } from "@/lib/server/paystack";
import { getSession } from "@/lib/server/session";

export async function POST(req: Request) {
  return handle(async () => {
    if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
    const t = await getSession();
    if (!t) return json({ error: "Log in to confirm your payment." }, 401);
    const reference = new URL(req.url).searchParams.get("reference") ?? "";
    return json({ status: await verify(t, reference) });
  });
}
