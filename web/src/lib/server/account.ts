import "server-only";
import { myStatus, type Tokens } from "./supabase";
import { paymentsFor, planOf } from "./paystack";
import type { Billing, PlanId } from "@/components/AppState";

export interface AccountInfo {
  username: string; premium: boolean; admin: boolean; plan: PlanId; billing: Billing;
  since: string | null; until: string | null; used: number; limit: number;
}

export async function accountInfo(t: Tokens): Promise<AccountInfo> {
  const status = await myStatus(t);
  const payments = status.premium ? await paymentsFor(t).catch(() => []) : [];
  return { username: status.username, premium: status.premium, admin: status.admin, used: status.used, limit: status.limit, ...planOf(status.premium, payments) };
}
