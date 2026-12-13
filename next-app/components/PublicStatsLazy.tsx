"use client";

import dynamic from "next/dynamic";
import type { PublicStats } from "@/lib/stats/publicStats";

// Recharts is heavy; load it after the sign-up form so first paint stays fast.
const PublicStatsCharts = dynamic(
  () => import("./PublicStatsCharts").then((m) => m.PublicStatsCharts),
  { ssr: false, loading: () => <div className="h-[30rem]" aria-hidden /> },
);

export function PublicStatsLazy({ stats }: { stats: PublicStats }) {
  return <PublicStatsCharts stats={stats} />;
}
