import type { Metadata } from "next";
import { PublicStatsLazy } from "@/components/PublicStatsLazy";
import { SignUpForm } from "@/components/SignUpForm";
import { getUkTomorrowDateString } from "@/lib/date/ukDate";
import { getPublicStats } from "@/lib/stats/getPublicStats";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Stats are cached for an hour; regenerate the page on the same cadence.
export const revalidate = 3600;

export default async function Home() {
  const stats = await getPublicStats();
  return (
    <div className="flex min-h-svh w-full items-center justify-center px-4 py-6 sm:px-6 md:py-10">
      <div className="w-full max-w-xl space-y-5">
        <SignUpForm
          councilCount={stats?.totals.councils ?? 0}
          sampleDate={getUkTomorrowDateString()}
        />
        {stats && stats.totals.users > 0 && <PublicStatsLazy stats={stats} />}
      </div>
    </div>
  );
}
