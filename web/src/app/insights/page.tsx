import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { InsightCharts } from "@/components/InsightCharts";

export const metadata: Metadata = { title: "Insights · PredictArena" };

export default function Page() {
  return <SiteShell><InsightCharts /></SiteShell>;
}
