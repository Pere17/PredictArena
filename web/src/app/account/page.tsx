import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { AccountDashboard } from "@/components/account/AccountDashboard";

export const metadata: Metadata = { title: "My account · PredictArena", robots: { index: false } };

export default function AccountPage() {
  return <SiteShell><AccountDashboard /></SiteShell>;
}
