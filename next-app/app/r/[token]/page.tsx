import type { Metadata } from "next";
import Link from "next/link";
import { DatesCheck } from "@/components/DatesCheck";
import { ReminderPortalClient } from "@/components/ReminderPortalClient";
import { ShareWithNeighbour } from "@/components/ShareWithNeighbour";
import { WheelieBinIcon } from "@/components/WheelieBinIcon";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import {
  getBinBadgeStyle,
  getCollectionDayLabel,
} from "@/lib/bins/binBadgeStyle";
import { getCouncilCheckPath } from "@/lib/councils/councilCheckLink";
import { formatUkShortDate, getUkDateString } from "@/lib/date/ukDate";
import { loadPortalView } from "@/lib/reminders/portalService";

export const dynamic = "force-dynamic";

// Private links: keep them out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ReminderPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const view = await loadPortalView(token);

  if (!view) {
    return (
      <main className="mx-auto flex min-h-svh max-w-lg items-center justify-center px-4 py-8 sm:px-6">
        <Card className="w-full">
          <CardHeader className="px-5 pt-6 pb-3 sm:px-7">
            <h1 className="text-xl font-bold leading-none tracking-tight">
              Link Not Found
            </h1>
            <CardDescription className="text-sm">
              This Bin Day reminder link is invalid, expired, or your data has
              already been deleted.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5 pb-6 sm:px-7">
            <Link
              href="/"
              className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-blue-600/25 transition-colors hover:bg-primary/90"
            >
              Return to Bin Day sign-up
            </Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  const todayIso = getUkDateString();
  const [nextCollection, ...laterCollections] = view.upcoming;
  const nextLabel = nextCollection
    ? getCollectionDayLabel(nextCollection.collectionDate, todayIso)
    : null;

  return (
    <main className="mx-auto min-h-svh max-w-xl space-y-4 px-4 py-5 sm:px-6 md:py-10">
      <header className="flex items-center justify-between px-0.5 pt-0.5">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-bold tracking-tight text-foreground/90 transition-colors hover:text-foreground"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-blue-400/25 bg-blue-500/15 text-blue-400">
            <WheelieBinIcon className="h-3.5 w-3.5" />
          </span>
          <span>Bin Day</span>
        </Link>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
            view.isSubscribed
              ? "border-blue-400/20 bg-blue-500/15 text-blue-100"
              : "border-amber-500/25 bg-amber-500/15 text-amber-300"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              view.isSubscribed ? "bg-emerald-400" : "bg-amber-400"
            }`}
            aria-hidden="true"
          />
          {view.isSettingUp
            ? "Setting up"
            : view.isSubscribed
              ? "Active"
              : "Paused"}
        </span>
      </header>

      <Card>
        <CardHeader className="px-5 pt-5 pb-4 sm:px-6">
          <h1 className="text-xl font-bold leading-none tracking-tight sm:text-2xl">
            Your Reminders
          </h1>
          <CardDescription className="text-xs sm:text-sm">
            {view.councilName} ({view.outcode}) &middot;{" "}
            <span className="font-mono text-xs text-foreground/85">
              {view.maskedPhone}
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 px-5 pb-5 sm:px-6">
          {nextCollection ? (
            <>
              <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5 dark:bg-[#081224]">
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-blue-400">
                  {nextLabel} &middot;{" "}
                  {formatUkShortDate(nextCollection.collectionDate)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {nextCollection.binTypes.map((bin) => {
                    const style = getBinBadgeStyle(bin);
                    return (
                      <span
                        key={bin}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${style.pillClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dotClass}`}
                          aria-hidden="true"
                        />
                        {bin}
                      </span>
                    );
                  })}
                </div>
              </div>

              {laterCollections.length > 0 ? (
                <div>
                  <h2 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Upcoming collections
                  </h2>
                  <ul className="space-y-2">
                    {laterCollections.map((col) => (
                      <li
                        key={col.collectionDate}
                        className="flex items-start justify-between gap-3 rounded-xl border border-border/60 bg-muted/60 px-3 py-2.5 text-xs"
                      >
                        <span className="whitespace-nowrap font-semibold text-foreground">
                          {formatUkShortDate(col.collectionDate)}
                        </span>
                        <span className="flex flex-col items-end gap-1 text-right text-foreground/85">
                          {col.binTypes.map((bin) => {
                            const style = getBinBadgeStyle(bin);
                            return (
                              <span
                                key={bin}
                                className="inline-flex items-center gap-1.5"
                              >
                                <span
                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dotClass}`}
                                  aria-hidden="true"
                                />
                                {bin}
                              </span>
                            );
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <DatesCheck
                token={token}
                checkPath={getCouncilCheckPath(view.councilSlug)}
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {view.isSettingUp
                ? "You're signed up. We're working on getting bin dates for your address, and your texts will start automatically once we have them."
                : "We don't have your next bin dates yet. They'll show here as soon as we do."}
            </p>
          )}
        </CardContent>
      </Card>

      <ShareWithNeighbour councilSlug={view.councilSlug} />

      <ReminderPortalClient
        token={token}
        initialSubscribed={view.isSubscribed}
        isSettingUp={view.isSettingUp}
        reportedDate={view.reportedDate}
      />
    </main>
  );
}
