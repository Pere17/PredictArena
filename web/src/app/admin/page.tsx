import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { AdminDashboard } from "@/components/admin/AdminDashboard";

export const metadata: Metadata = { title: "Admin dashboard · PredictArena", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <SiteShell><AdminDashboard /></SiteShell>;
}
