import { z } from "zod";

/** Short links to post in each place: binday.org/linkedin counts as "linkedin". */
export const SHORT_LINK_SOURCES = [
  "linkedin",
  "whatsapp",
  "facebook",
  "instagram",
  "nextdoor",
  "reddit",
];

const SOURCE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/** Referring sites and Android apps we have a plain name for. */
const KNOWN_REFERRERS: [RegExp, string][] = [
  [/^com\.google\.android\.gm$|^mail\.google\.com$/, "gmail"],
  [/^com\.google\.android\.googlequicksearchbox$/, "google"],
  [/(^|\.)google\.(com|co\.[a-z]{2}|[a-z]{2})$/, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$|^com\.linkedin\.android$/, "linkedin"],
  [/(^|\.)facebook\.com$|^com\.facebook\./, "facebook"],
  [/(^|\.)instagram\.com$|^com\.instagram\.android$/, "instagram"],
  [/(^|\.)whatsapp\.com$|^com\.whatsapp$/, "whatsapp"],
  [/(^|\.)nextdoor\.(com|co\.uk)$/, "nextdoor"],
  [/(^|\.)reddit\.com$|^com\.reddit\.frontpage$/, "reddit"],
  [/^t\.co$|^(www\.)?(x|twitter)\.com$/, "x"],
  [/(^|\.)github\.com$/, "github"],
  [/(^|\.)bilalminhas\.com$/, "portfolio"],
  [/(^|\.)chatgpt\.com$/, "chatgpt"],
];

/** Private /r/<token> addresses never match, so a token cannot be saved. */
const PUBLIC_PATH = /^\/(bins(\/[a-z0-9-]{1,60})?|privacy|thank-you)?$/;

export const visitSourceSchema = z.object({
  source: z.string().regex(SOURCE_PATTERN),
  referrerHost: z
    .string()
    .max(120)
    .regex(/^[a-z0-9._-]+$/)
    .nullable(),
  landingPath: z.string().regex(PUBLIC_PATH),
});

export type VisitSource = z.infer<typeof visitSourceSchema>;

function hostOf(referrer: string): string | null {
  try {
    return new URL(referrer).hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

const withoutWww = (host: string) => host.replace(/^www\./, "");

/**
 * Where a visit came from. A tagged link wins, because many apps hide the site
 * a visitor came from. With neither, it is "direct".
 *
 * Returns null for pages that are not public, such as /r/<token> and /admin.
 */
export function getVisitSource(
  pageUrl: string,
  referrer: string
): VisitSource | null {
  const url = new URL(pageUrl);
  const landingPath = url.pathname.replace(/(.)\/$/, "$1");
  if (!PUBLIC_PATH.test(landingPath)) return null;

  const host = hostOf(referrer);
  const referrerHost =
    host && withoutWww(host) !== withoutWww(url.hostname) ? host : null;

  const tag = (
    url.searchParams.get("ref") ??
    url.searchParams.get("utm_source") ??
    ""
  ).toLowerCase();

  let source = "direct";
  if (tag === "share") source = "neighbour";
  else if (SOURCE_PATTERN.test(tag)) source = tag;
  else if (referrerHost) {
    source =
      KNOWN_REFERRERS.find(([pattern]) => pattern.test(referrerHost))?.[1] ??
      "other";
  }
  return { source, referrerHost, landingPath };
}

/** Plain name for a source, for the admin page. */
export function sourceLabel(source: string): string {
  const names: Record<string, string> = {
    direct: "Unknown (no source sent)",
    neighbour: "Tell a neighbour link",
    linkedin: "LinkedIn",
    whatsapp: "WhatsApp",
    github: "GitHub",
    chatgpt: "ChatGPT",
    duckduckgo: "DuckDuckGo",
    portfolio: "bilalminhas.com",
  };
  return names[source] ?? source.charAt(0).toUpperCase() + source.slice(1);
}

export function getDevice(userAgent: string): "bot" | "mobile" | "desktop" {
  if (
    !userAgent ||
    /bot\b|crawl|spider|headless|lighthouse|preview|facebookexternalhit/i.test(
      userAgent
    )
  ) {
    return "bot";
  }
  return /mobi|android|iphone|ipad/i.test(userAgent) ? "mobile" : "desktop";
}
