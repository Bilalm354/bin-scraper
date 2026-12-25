import type { MetadataRoute } from "next";
import { COUNCIL_PAGES } from "@/lib/councils/councilPages";

const SITE = "https://www.binday.org";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/` },
    { url: `${SITE}/bins` },
    ...COUNCIL_PAGES.map(({ slug }) => ({ url: `${SITE}/bins/${slug}` })),
    { url: `${SITE}/privacy` },
  ];
}
