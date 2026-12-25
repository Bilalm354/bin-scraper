import type { Metadata } from "next";
import Link from "next/link";
import { PublicStatsLazy } from "@/components/PublicStatsLazy";
import { SignUpForm } from "@/components/SignUpForm";
import { COUNCIL_PAGES } from "@/lib/councils/councilPages";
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
        <nav aria-labelledby="council-list" className="px-1 text-center">
          <h2
            id="council-list"
            className="mb-2 text-sm font-semibold text-foreground"
          >
            Bin day texts by area
          </h2>
          <ul className="flex flex-wrap justify-center gap-x-4">
            {COUNCIL_PAGES.map(({ slug, place }) => (
              <li key={slug}>
                <Link
                  href={`/bins/${slug}`}
                  className="inline-block py-1.5 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  {place}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
