import Link from "next/link";
import { ReminderPortalClient } from "@/components/ReminderPortalClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatUkShortDate } from "@/lib/date/ukDate";
import { loadPortalView } from "@/lib/reminders/portalService";

export const dynamic = "force-dynamic";

export default async function ReminderPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const view = await loadPortalView(token);

  if (!view) {
    return (
      <main className="mx-auto flex min-h-svh max-w-lg items-center justify-center p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Link Not Found</CardTitle>
            <CardDescription>
              This Bin Day reminder link is invalid, expired, or your data has
              already been deleted.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/"
              className="text-sm font-medium text-primary underline underline-offset-4"
            >
              Return to Bin Day sign-up
            </Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-svh max-w-xl space-y-6 p-6 md:py-10">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">Bin Day Settings</CardTitle>
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                view.isSubscribed
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "bg-amber-500/15 text-amber-400"
              }`}
            >
              {view.isSubscribed ? "Active" : "Paused"}
            </span>
          </div>
          <CardDescription>
            {view.councilName} ({view.outcode}) &middot; Mobile {view.maskedPhone}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Upcoming Collections
          </h2>
          {view.upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No upcoming collections cached yet for your address.
            </p>
          ) : (
            <ul className="space-y-2">
              {view.upcoming.map((col) => (
                <li
                  key={col.collectionDate}
                  className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                >
                  <span className="font-medium">
                    {formatUkShortDate(col.collectionDate)}
                  </span>
                  <span className="text-right text-muted-foreground">
                    {col.binTypes.join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ReminderPortalClient
        token={token}
        initialSubscribed={view.isSubscribed}
        reportedDate={view.reportedDate}
      />
    </main>
  );
}
