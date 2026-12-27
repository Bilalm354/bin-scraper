"use client";

import { useEffect, useState } from "react";
import { WheelieBinIcon } from "@/components/WheelieBinIcon";
import { getUkTomorrowDateString } from "@/lib/date/ukDate";
import { SAMPLE_LINK, sampleReminderBody } from "@/lib/reminders/sampleReminder";

/** Example reminder drawn as a phone message, dated for tomorrow. */
export function SampleText({ initialDate }: { initialDate: string }) {
  const [dateStr, setDateStr] = useState(initialDate);

  // The page is cached, so the server's date can be old by the time it is seen.
  useEffect(() => setDateStr(getUkTomorrowDateString()), []);

  return (
    <figure className="mb-5">
      <figcaption className="mb-2 text-center text-xs font-medium text-muted-foreground">
        The evening before, you get a text like this:
      </figcaption>
      <div className="rounded-2xl border border-border/70 bg-muted/60 px-3.5 pb-4 pt-3">
        <div className="mb-3 flex flex-col items-center gap-1 border-b border-border/50 pb-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400">
            <WheelieBinIcon className="h-4 w-4" />
          </span>
          <span className="text-xs font-semibold text-foreground">Bin Day</span>
        </div>
        <p className="mb-2 text-center text-[11px] text-muted-foreground">
          Tonight
        </p>
        <p className="w-fit max-w-[88%] whitespace-pre-line rounded-[20px] rounded-bl-md bg-slate-200 px-3.5 py-2.5 text-sm leading-snug text-slate-900 dark:bg-slate-700 dark:text-slate-50">
          {sampleReminderBody(dateStr)}
          <span className="whitespace-nowrap underline underline-offset-2">
            {SAMPLE_LINK}
          </span>
        </p>
      </div>
    </figure>
  );
}
