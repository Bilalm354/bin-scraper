"use client";

import { useState, useTransition } from "react";
import { createCalendarLink, resetCalendarLink } from "@/app/r/[token]/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const LINK_BUTTON_CLASS =
  "inline-flex h-10 items-center justify-center rounded-xl border border-border/80 bg-secondary px-3 text-sm font-semibold text-secondary-foreground transition-colors hover:bg-secondary/80";

export function CalendarLinkCard({
  token,
  host,
  initialCalendarToken,
}: {
  token: string;
  host: string;
  initialCalendarToken: string | null;
}) {
  const [calendarToken, setCalendarToken] = useState(initialCalendarToken);
  const [confirmReset, setConfirmReset] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const path = `${host}/cal/${calendarToken}.ics`;
  const httpsUrl = `https://${path}`;
  const webcalUrl = `webcal://${path}`;
  const googleUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`;

  function requestLink(action: typeof createCalendarLink, done?: string) {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const res = await action({ token });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setCalendarToken(res.calendarToken);
        setConfirmReset(false);
        setMessage(done ?? null);
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  async function handleCopy() {
    setError(null);
    try {
      await navigator.clipboard.writeText(httpsUrl);
      setMessage("Link copied.");
    } catch {
      setMessage(null);
      setError("Could not copy. Press and hold the link to copy it.");
    }
  }

  return (
    <Card>
      <CardHeader className="px-5 pt-5 pb-3 sm:px-6">
        <CardTitle className="text-lg font-bold tracking-tight">
          Add to Your Calendar
        </CardTitle>
        <CardDescription className="text-xs sm:text-sm">
          Bin days in Google Calendar, Apple Calendar or Home Assistant. New
          dates appear on their own.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3.5 px-5 pb-5 sm:px-6">
        {calendarToken ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <a href={webcalUrl} className={LINK_BUTTON_CLASS}>
                Apple Calendar
              </a>
              <a
                href={googleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK_BUTTON_CLASS}
              >
                Google Calendar
              </a>
            </div>
            <p className="text-xs text-muted-foreground">
              Google only lets you add it on a computer. It then shows on your
              phone too.
            </p>

            <div className="space-y-1.5">
              <label htmlFor="calendar-link" className="text-xs font-medium">
                Home Assistant and other apps
              </label>
              <div className="flex gap-2">
                <input
                  id="calendar-link"
                  readOnly
                  value={httpsUrl}
                  onFocus={(e) => e.target.select()}
                  className="h-10 min-w-0 flex-1 truncate rounded-xl border border-input bg-background/80 px-3 font-mono text-xs focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 dark:bg-[#070D19]"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleCopy}
                  className="h-10 rounded-xl border border-border/80 font-semibold"
                >
                  Copy
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                In Home Assistant, add the Remote Calendar integration and paste
                this link.
              </p>
            </div>

            <p className="text-xs text-muted-foreground">
              Shows bin types and dates only, never your address. Anyone with
              the link can see them, so keep it private.
            </p>
          </>
        ) : (
          <Button
            type="button"
            onClick={() => requestLink(createCalendarLink)}
            disabled={isPending}
            className="h-10 w-full rounded-xl font-semibold"
          >
            {isPending ? "Creating..." : "Create my calendar link"}
          </Button>
        )}

        <div aria-live="polite">
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {message ? <p className="text-sm text-emerald-400">{message}</p> : null}
        </div>

        {calendarToken ? (
          <div className="border-t border-border/60 pt-3.5">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-border/80 text-xs font-medium text-foreground/85 transition-colors hover:bg-secondary"
              >
                Reset link
              </button>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-muted-foreground">
                  The old link stops working straight away. You will need to add
                  the new one to each calendar.
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() =>
                      requestLink(
                        resetCalendarLink,
                        "New link ready. The old one no longer works."
                      )
                    }
                    disabled={isPending}
                    className="h-10 flex-1 rounded-xl font-semibold"
                  >
                    {isPending ? "Resetting..." : "Reset link"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmReset(false)}
                    disabled={isPending}
                    className="h-10 rounded-xl"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
