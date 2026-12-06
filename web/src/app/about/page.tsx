import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { About } from "@/components/About";
import { WhyUs } from "@/components/WhyUs";

export const metadata: Metadata = { title: "About · PredictArena" };

export default function Page() {
  return <SiteShell><About /><WhyUs /></SiteShell>;
}
