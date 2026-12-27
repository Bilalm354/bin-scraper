import { getVisitSource, type VisitSource } from "./visitSource";

let current: VisitSource | null | undefined;

/**
 * This visit's source, worked out once per page load. It is kept in memory
 * only: saving it on the visitor's device would need their consent.
 */
export function getCurrentVisit(): VisitSource | null {
  if (current === undefined) {
    current = getVisitSource(window.location.href, document.referrer);
  }
  return current;
}
