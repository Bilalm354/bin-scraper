/**
 * Page address for visitor counts.
 *
 * - Reminder links (/r/<token>) open a household's portal, so the token is
 *   removed before anything is sent.
 * - Visits from a "tell a neighbour" link are counted under /shared. Vercel's
 *   Hobby plan has no custom events, so the path carries it.
 * - Every other query and hash is dropped.
 */
export function analyticsUrl(raw: string): string {
  const url = new URL(raw);
  const shared = url.searchParams.get("ref") === "share";
  let path = url.pathname.replace(/^\/r\/.+$/, "/r/[token]");
  if (shared) path = path === "/" ? "/shared" : `/shared${path}`;
  return `${url.origin}${path}`;
}
