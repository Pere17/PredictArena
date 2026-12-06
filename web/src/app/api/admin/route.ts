import { dataHealth, listActions, listPayments, listUsers, requireAdmin } from "@/lib/server/admin";
import { handle, json } from "@/lib/server/http";

/** Everything the admin dashboard shows, in one request. Admins only. */
export async function GET() {
  return handle(async () => {
    const { t, username } = await requireAdmin();
    const [users, payments, actions, health] = await Promise.all([listUsers(t), listPayments(t), listActions(t), dataHealth()]);
    return json({ me: username, users, payments, actions, health });
  });
}
