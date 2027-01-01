import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";

export default function PrivacyPage() {
  return (
    <main className="mx-auto min-h-svh max-w-2xl px-4 py-6 sm:px-6 md:py-12">
      <Card>
        <CardHeader className="px-5 pt-6 pb-4 sm:px-7">
          <h1 className="text-2xl font-bold leading-none tracking-tight sm:text-3xl">
            Privacy &amp; SMS Consent Notice
          </h1>
          <CardDescription>
            How Bin Day collects, protects, and lets you delete your personal data
            (UK GDPR &amp; PECR).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 px-5 pb-6 text-sm leading-relaxed text-muted-foreground sm:px-7">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">
              1. What we collect &amp; why
            </h2>
            <p>
              When you verify your mobile number and sign up, we store your name,
              UK mobile number, and property address (house number/name, postcode,
              and optional street/UPRN) strictly to look up your local
              council&apos;s waste collection dates and text you the evening
              before a collection, or when your usual day has changed. If we do not cover your council yet, we keep
              the same details so we can add it and start your texts.
            </p>
            <p>
              We also save how you found us: the site or link you came from, the
              page you arrived on, and your answer if you tell us how you heard
              about Bin Day.
            </p>
            <p>
              We save whether each text was delivered. If something goes wrong,
              we keep the error for 30 days with phone numbers, emails and
              postcodes removed.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">
              2. Processors &amp; security
            </h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Database:</strong> Stored in PostgreSQL (Supabase) with
                Row Level Security enabled so public API access is blocked.
              </li>
              <li>
                <strong>SMS delivery:</strong> Sent via Voodoo SMS. We never sell
                your number or send marketing messages.
              </li>
              <li>
                <strong>Bot check:</strong> Vercel BotID checks that sign-ups
                come from a real browser before we send a code.
              </li>
              <li>
                <strong>Council lookups:</strong> Postcodes/addresses are checked
                against <code>postcodes.io</code> and your local council&apos;s
                collection schedule service. Application logs and Discord alerts
                redact all personal information.
              </li>
              <li>
                <strong>Visitor counts:</strong> Vercel Web Analytics counts page
                visits without cookies. Your private reminder link is removed from
                the page address first. We also keep our own anonymous count of
                which sites and links people arrive from, and whether they were
                on a phone or computer. It uses no cookies and does not include
                your IP address.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">
              3. Your rights: pause, unsubscribe, or erase
            </h2>
            <p>
              Every reminder SMS contains a private one-tap link (
              <code>binday.org/r/...</code>) where you can report wrong reminders,
              pause texts immediately, or permanently erase your account and all
              associated logs. You can also contact{" "}
              <a
                href="mailto:help@binday.org"
                className="text-foreground underline underline-offset-4"
              >
                help@binday.org
              </a>
              .
            </p>
          </section>

          <div className="pt-2">
            <Link
              href="/"
              className="text-sm font-medium text-primary underline underline-offset-4"
            >
              Back to Bin Day sign-up
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
