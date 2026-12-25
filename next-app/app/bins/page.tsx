import type { Metadata } from "next";
import Link from "next/link";
import { FaChevronRight } from "react-icons/fa";
import { Card, CardContent } from "@/components/ui/card";
import { COUNCIL_PAGES } from "@/lib/councils/councilPages";

const title = "Bin days by council | Bin Day";
const description =
  "Bin collection holiday changes and free reminder texts, council by council.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/bins" },
  openGraph: {
    title,
    description,
    url: "/bins",
    siteName: "binday.org",
    locale: "en_GB",
    type: "website",
    images: ["/opengraph-image"],
  },
};

export default function CouncilsPage() {
  return (
    <main className="mx-auto w-full max-w-xl space-y-6 px-4 py-5 sm:px-6 md:py-10">
      <Link href="/" className="inline-block py-2 font-bold">
        Bin Day
      </Link>
      <div className="space-y-2">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">
          Councils we text for
        </h1>
        <p className="leading-relaxed text-foreground/80">
          Pick yours for holiday changes and collection details.
        </p>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {COUNCIL_PAGES.map(({ slug, place }) => (
          <li key={slug}>
            <Link
              href={`/bins/${slug}`}
              className="flex min-h-[52px] items-center justify-between px-4 hover:bg-accent"
            >
              {place}
              <FaChevronRight
                className="text-xs text-muted-foreground"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="text-lg font-bold">Yours not listed?</h2>
          <p className="text-[15px] leading-relaxed text-foreground/80">
            Every UK home can sign up. We&apos;ll look into your council, and
            your texts start once it&apos;s working.
          </p>
          <Link
            href="/"
            className="flex h-12 w-full items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Sign up
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
