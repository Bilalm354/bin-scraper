"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  confirmDates,
  reportInaccurateReminder,
} from "@/app/r/[token]/actions";

/** Asks people to compare our dates with the council, which only they can do. */
export function DatesCheck({
  token,
  checkPath,
}: {
  token: string;
  /** Link to the council's own checker, when we have one. */
  checkPath: string | null;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function answer(areRight: boolean) {
    setError(null);
    startTransition(async () => {
      const res = areRight
        ? await confirmDates({ token })
        : await reportInaccurateReminder({
            token,
            category: "wrong_day",
            note: "Answered No to: Are these dates right?",
          });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setMessage(
        areRight
          ? "Thanks for checking."
          : "Thanks, we'll check your dates. Use the form below to tell us what's wrong."
      );
    });
  }

  return (
    <div className="space-y-3 border-t border-border/60 pt-4">
      <div>
        <h2 className="text-sm font-semibold">Are these dates right?</h2>
        {checkPath ? (
          <a
            href={checkPath}
            target="_blank"
            rel="noreferrer"
            className="inline-block py-1 text-sm text-blue-600 underline underline-offset-4 dark:text-blue-300"
          >
            Compare with the council site
          </a>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
          {message}
        </p>
      ) : (
        <div className="flex gap-2">
          {[true, false].map((areRight) => (
            <Button
              key={String(areRight)}
              type="button"
              variant="secondary"
              disabled={isPending}
              onClick={() => answer(areRight)}
              className="h-11 flex-1 rounded-xl border border-border/80 font-semibold"
            >
              {areRight ? "Yes" : "No"}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
