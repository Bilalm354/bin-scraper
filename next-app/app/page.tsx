import { PublicStatsLazy } from "@/components/PublicStatsLazy";
import { SignUpForm } from "@/components/SignUpForm";
import { getPublicStats } from "@/lib/stats/getPublicStats";

// Stats are cached for an hour; regenerate the page on the same cadence.
export const revalidate = 3600;

export default async function Home() {
  const stats = await getPublicStats();
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-xl space-y-6">
        <SignUpForm />
        {stats && stats.totals.users > 0 && <PublicStatsLazy stats={stats} />}
      </div>
    </div>
  );
}
