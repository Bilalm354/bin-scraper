import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShareWithNeighbour } from "@/components/ShareWithNeighbour";
import { SignUpForm } from "@/components/SignUpForm";
import { Card, CardContent } from "@/components/ui/card";
import { COUNCIL_PAGES, getCouncilPage } from "@/lib/councils/councilPages";
import { needsCalendarSetup } from "@/lib/councils/needsCalendarSetup";
import { getUkTomorrowDateString } from "@/lib/date/ukDate";

export const revalidate = 3600;
export const dynamicParams = false;

type Props = { params: Promise<{ council: string }> };

export function generateStaticParams() {
  return COUNCIL_PAGES.map(({ slug }) => ({ council: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = getCouncilPage((await params).council);
  if (!page) return {};
  const title = `${page.place} bin day reminders by text | Bin Day`;
  const description = `Get a free text the night before your bins are collected in ${page.place}. No app needed.`;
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

export default async function CouncilBinsPage({ params }: Props) {
  const page = getCouncilPage((await params).council);
  if (!page) notFound();

  return (
    <main className="flex min-h-svh w-full items-center justify-center px-4 py-6 sm:px-6 md:py-10">
      <div className="w-full max-w-xl space-y-5">
        <SignUpForm place={page.place} sampleDate={getUkTomorrowDateString()} />

        <Card>
          <CardContent className="space-y-5 px-5 py-6 text-sm leading-relaxed text-muted-foreground sm:px-7">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground">
                Which bins the texts cover in {page.place}
              </h2>
              <ul className="list-disc space-y-1 pl-5">
                {page.bins.map((bin) => (
                  <li key={bin}>{bin}</li>
                ))}
              </ul>
              <p>Your home may have a different mix.</p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-foreground">
                How we get your dates
              </h2>
              <p>
                {needsCalendarSetup(page)
                  ? `${page.council} doesn't allow automatic lookups, so we set your dates up from its collection calendar. Add your next collection date when you sign up, or leave it blank and your texts start once we've set it up.`
                  : `We check your address with ${page.council}'s collection dates every day. If we can't get yours straight away, we'll look into it and your texts start once it's working.`}
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-semibold text-foreground">
                Know someone who forgets?
              </h2>
              <ShareWithNeighbour councilSlug={page.slug} />
            </section>

            <p className="text-xs">
              Bin Day is independent and not run by {page.council}.{" "}
              <Link
                href="/"
                className="text-foreground underline underline-offset-4"
              >
                Not in {page.place}?
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
