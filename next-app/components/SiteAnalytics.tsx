"use client";

import { Analytics } from "@vercel/analytics/next";
import { analyticsUrl } from "@/lib/analytics/analyticsUrl";

/** Anonymous visitor counts, with reminder tokens removed from the address. */
export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => ({ ...event, url: analyticsUrl(event.url) })}
    />
  );
}
