import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { AuthPage } from "@/components/auth/AuthPage";

export const metadata: Metadata = { title: "Log in · PredictArena", description: "Log in to PredictArena with your username and password.", robots: { index: false } };

export default function LoginPage() {
  return <SiteShell><AuthPage mode="login" /></SiteShell>;
}
