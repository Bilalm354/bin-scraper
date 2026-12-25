import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CouncilHolidayChanges } from "@/components/CouncilHolidayChanges";
import { ShareWithNeighbour } from "@/components/ShareWithNeighbour";
import { Card, CardContent } from "@/components/ui/card";
import { COUNCIL_FACTS, getCurrentHolidays } from "@/lib/councils/councilFacts";
import { COUNCIL_PAGES, getCouncilPage } from "@/lib/councils/councilPages";
import { needsCalendarSetup } from "@/lib/councils/needsCalendarSetup";
import { getUkDateString } from "@/lib/date/ukDate";

export const revalidate = 3600;
export const dynamicParams = false;

type Props = { params: Promise<{ council: string }> };

export function generateStaticParams() {
  return COUNCIL_PAGES.map(({ slug }) => ({ council: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = getCouncilPage((await params).council);
  if (!page) return {};
  const title = `${page.place} bin days and reminder texts | Bin Day`;
  const description = `Holiday changes to ${page.place} bin collections, and a free text the night before yours. No app needed.`;
  const path = `/bins/${page.slug}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: "binday.org",
      locale: "en_GB",
      type: "website",
      // Setting openGraph here drops the site's own card, so name it again.
      images: ["/opengraph-image"],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/opengraph-image"],
    },
  };
}

/** "25 December 2026" */
function formatLongDate(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/London",
  });
}

function Source({ url, checkedOn }: { url: string; checkedOn: string }) {
  return (
    <p className="text-[13px] text-muted-foreground">
      Checked {formatLongDate(checkedOn)} against{" "}
      <a href={url} className={linkClass}>
        {new URL(url).hostname.replace(/^www\./, "")}
      </a>
    </p>
  );
}

const linkClass =
  "text-blue-600 underline underline-offset-4 dark:text-blue-300";

const signUpClass =
  "flex h-12 w-full items-center justify-center rounded-xl bg-primary text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90";

export default async function CouncilBinsPage({ params }: Props) {
  const page = getCouncilPage((await params).council);
  if (!page) notFound();
  const { checkUrl, frequencies, outBy } = COUNCIL_FACTS[page.slug];
  const holidays = getCurrentHolidays(page.slug, getUkDateString());

  return (
    <main className="mx-auto w-full max-w-xl space-y-7 px-4 py-5 sm:px-6 md:py-10">
      <nav className="flex items-center justify-between">
        <Link href="/" className="py-2 font-bold">
          Bin Day
        </Link>
        <Link href="/bins" className={`py-2 text-sm ${linkClass}`}>
          All councils
        </Link>
      </nav>

      <Card>
        <CardContent className="space-y-3 px-5 py-6">
          <h1 className="text-balance text-[28px] font-bold leading-tight tracking-tight">
            {page.place} bin days
          </h1>
          <p className="leading-relaxed text-foreground/80">
            Get a free text the night before your bins go out.
          </p>
          <Link href="/" className={signUpClass}>
            Get bin day texts
          </Link>
          <a
            href={checkUrl}
            className={`block py-1.5 text-center text-sm ${linkClass}`}
          >
            Check your day on the council site
          </a>
        </CardContent>
      </Card>

      {holidays && (
        <div className="space-y-3">
          <CouncilHolidayChanges holidays={holidays} />
          <Source url={holidays.source} checkedOn={holidays.checkedOn} />
        </div>
      )}

      {frequencies && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold tracking-tight">
            How often bins are collected
          </h2>
          <dl className="divide-y divide-border rounded-xl border border-border bg-card text-[15px]">
            {frequencies.rows.map(({ bin, howOften }) => (
              <div key={bin} className="flex justify-between gap-4 px-3.5 py-3">
                <dt className="font-medium">{bin}</dt>
                <dd className="shrink-0 text-foreground/80">{howOften}</dd>
              </div>
            ))}
          </dl>
          <Source url={frequencies.source} checkedOn={frequencies.checkedOn} />
        </section>
      )}

      {(!frequencies || frequencies.partial) && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold tracking-tight">
            Bins our texts name
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-[15px] text-foreground/80">
            {page.bins.map((bin) => (
              <li key={bin}>{bin}</li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Your home may have a different mix.
          </p>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-bold tracking-tight">Your bin day</h2>
        <p className="text-[15px] leading-relaxed text-foreground/80">
          {outBy ? `Bins need to be out by ${outBy}. ` : ""}
          Your day depends on your address.{" "}
          {needsCalendarSetup(page)
            ? `${page.council} doesn't allow automatic lookups, so we set your dates up from its collection calendar. Add your next collection date when you sign up, or leave it blank and your texts start once we've set it up.`
            : `We check ${page.council}'s dates for it every day. If we can't get yours straight away, we'll look into it and your texts start once it's working.`}
        </p>
        <Link href="/" className={signUpClass}>
          Get bin day texts
        </Link>
        <ShareWithNeighbour councilSlug={page.slug} />
      </section>

      <p className="text-center text-[13px] text-muted-foreground">
        Bin Day is independent and not run by {page.council}.
      </p>
    </main>
  );
}
