import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { AuthPage } from "@/components/auth/AuthPage";

export const metadata: Metadata = { title: "Create your free account · PredictArena", description: "Sign up free for 3 football predictions a day. Just a username and a password." };

export default function SignupPage() {
  return <SiteShell><AuthPage mode="signup" /></SiteShell>;
}
