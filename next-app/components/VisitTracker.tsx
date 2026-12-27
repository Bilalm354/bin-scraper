"use client";

import { useEffect } from "react";
import { getCurrentVisit } from "@/lib/visits/currentVisit";

let sent = false;

/** Saves one anonymous visit when someone arrives from outside the site. */
export function VisitTracker() {
  useEffect(() => {
    // Read it even when nothing is sent: a later sign-up uses it.
    const visit = getCurrentVisit();
    if (sent || !visit) return;
    sent = true;

    const [navigation] = performance.getEntriesByType(
      "navigation"
    ) as PerformanceNavigationTiming[];
    if (navigation && navigation.type !== "navigate") return;
    if (document.referrer.startsWith(`${window.location.origin}/`)) return;

    void fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(visit),
      keepalive: true,
    }).catch(() => {});
  }, []);

  return null;
}
