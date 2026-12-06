import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { Simulator } from "@/components/Simulator";

export const metadata: Metadata = { title: "Aviator simulator · PredictArena" };

export default function Page() {
  return <SiteShell><Simulator /></SiteShell>;
}
