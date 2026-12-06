import type { Billing, PlanId } from "@/components/AppState";
import { body, handle, json, originOf, sameOrigin } from "@/lib/server/http";
import { initialize } from "@/lib/server/paystack";
import { getSession } from "@/lib/server/session";

export async function POST(req: Request) {
  return handle(async () => {
    if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
    const t = await getSession();
    if (!t) return json({ error: "Log in to continue." }, 401);
    const { plan, billing } = await body<{ plan: PlanId; billing: Billing }>(req);
    if ((plan !== "premium" && plan !== "pro") || (billing !== "monthly" && billing !== "yearly")) return json({ error: "Choose a plan." }, 400);
    const { url, reference } = await initialize(t, plan, billing, originOf(req));
    return json({ url, reference });
  });
}
