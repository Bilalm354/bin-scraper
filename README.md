# Bin Day — Automated UK Waste Collection SMS Reminders

**▶ Live: [binday.org](https://www.binday.org)** (UK postcodes)

Bin Day tells UK residents exactly which bin(s) to put out the evening before collection day — via a concise, single-segment SMS with a one-tap link to report wrong reminders, pause alerts, or erase personal data.

Next.js 15 · React 19 · TypeScript · Supabase Postgres (Drizzle) · Python (`uk-bin-collection`, Selenium) · GitHub Actions · Vercel Cron · Gemini API · Jest

**Status (Dec 2026):** live in production, texting real households across 14 councils the evening before collection, with schedule syncs twice a day.

**Who can sign up:** everyone in the UK, whatever their council. If we can already get the bin dates, texts start automatically. If not, the sign-up is saved and we work on that council, then switch the texts on.

See [`docs/SPEC.md`](docs/SPEC.md) for live rollout status, environment/secrets setup, and the future roadmap.

## System Architecture

```mermaid
flowchart LR
  User["Resident Sign-Up (/)\nPostcode Auto-Detect + 6-Digit SMS OTP"] --> DB[(Supabase PostgreSQL\nRLS Locked)]
  GHA["GitHub Actions Daily Sync\n(started by Vercel Cron 05:15 + 15:45 UTC, Zero SMS Secrets)"] --> Providers
  subgraph Providers["Unified Provider Layer"]
    API["Direct Council APIs\n(Camden JSON)"]
    ICS["ICS Feeds\n(RFC 5545)"]
    Recurrence["Deterministic Recurrence Engine\n(Boston / Turnstile-gated Councils)"]
    Python["Python Worker\n(uk-bin-collection: 340+ UK Councils)"]
  end
  Providers --> Watchdogs["Accuracy Watchdogs\nWeekday Drift + GOV.UK Bank Holidays"]
  Watchdogs -->|"Valid schedules"| DB
  Watchdogs -->|"Anomalies / Failures"| Alerts["Zero-PII Discord Alerts + GitHub Issues"]
  Alerts --> Gemini["GitHub Actions Gemini AI Triage\n(gemini-2.5-flash Root-Cause Plan)"]
  Cron["Vercel Cron (18:30 UTC, retry 20:00)\nEurope/London GMT/BST Aware"] --> DB
  Cron -->|"SMS_MODE Gate + Dedup"| Voodoo["Voodoo SMS (<=160 chars GSM-7)"]
  Voodoo --> Portal["binday.org/r/[token]\nReport Issue / Unsubscribe / GDPR Delete"]
```

## Key Engineering Highlights

- **Hard SMS Safety Guardrails (`next-app/functions/sendSms.ts`):**
  - `SMS_MODE` defaults to `dry-run` (never calls Voodoo SMS).
  - `test` mode enforces an explicit `SMS_TEST_ALLOWLIST` (blocking any other number before HTTP dispatch).
  - `live` mode adds a defense-in-depth `NODE_ENV === "production"` interlock and database unique index (`notification_logs_live_sent_unique`) preventing duplicate sends.
- **Multi-Council Lookup (`348` UK local authorities in the registry, `14` live with real households so far):**
  - Resolves UK postcodes via `postcodes.io` (ONS LAD code + name fallback), with optional **Ordnance Survey Places API** (`OS_PLACES_API_KEY`) for 1-click sign-up address selection and automatic UPRN enrichment.
  - Uses direct JSON APIs (Camden) and pure-TS `.ics` parsing where available, a pinned Python worker (`workers/uk_bin_worker.py` paired with a `selenium/standalone-chrome` service container in GitHub Actions for JS-heavy councils like St Helens and Croydon), and a deterministic calendar **Recurrence Engine + Holiday Overrides** for Cloudflare Turnstile-protected councils like **Boston Borough Council** (never bypassing CAPTCHAs).
- **Proactive Accuracy & Self-Healing Loop:**
  - **Pre-save validation (`validateSchedule.ts`):** rejects past dates, stale/distant dates (>35 days), HTML pollution, and weekday drift outside UK bank holidays.
  - **GOV.UK Bank Holiday Watchdog (`bankHolidays.ts`):** polls `gov.uk/bank-holidays.json` and opens reminders 14 days before upcoming bank holidays for recurrence councils.
  - **User Feedback (`binday.org/r/[token]`):** every SMS includes a token link to report a wrong day or stop texts in 1 tap.
  - **Gemini AI Issue Triage (`.github/workflows/ai-issue-triage.yml`):** automatically investigates `scraper-bug`, `inaccurate-report`, and `bank-holiday-alert` GitHub Issues using Gemini API and posts root-cause hypotheses and fix plans.
- **Privacy & UK GDPR Compliance:**
  - Supabase Row Level Security (`ENABLE ROW LEVEL SECURITY`) with `anon`/`authenticated` PostgREST privileges revoked across all tables.
  - Zero PII in application logs, Discord webhooks, or GitHub Issues.
  - Self-serve pause/unsubscribe, `/privacy` notice, explicit SMS consent, and 2-step permanent account erasure.

## Local Development

```bash
cd next-app
cp .env.example .env
yarn install
yarn dev
```

### Verification Commands

```bash
# Node TypeScript, ESLint, Jest unit tests, and production build
cd next-app
yarn typecheck
yarn lint
yarn test
yarn build

# Python worker & Gemini triage script tests (from repo root)
python3 -m unittest discover -s workers -v
node --check .github/scripts/gemini-triage.mjs
node --test .github/scripts/gemini-triage.test.mjs
```

## Production Rollout Checklist

1. Apply `next-app/supabase/migrations/0001_v2_foundation.sql` in Supabase SQL Editor.
2. Backfill existing users safely (dry-run first; set `OS_PLACES_API_KEY` if you want automatic UPRN/street backfill):
   ```bash
   cd next-app
   yarn users:backfill
   yarn users:backfill --apply
   ```
3. Configure Vercel & GitHub Secrets (`DATABASE_URL` via Supabase **Session pooler** IPv4 URI, `VOODOO_SMS_API_KEY`, `CRON_SECRET`, `OTP_SECRET`, `ADMIN_PASSWORD`, `GEMINI_API_KEY`, optional `OS_PLACES_API_KEY`, Discord webhooks).
4. Keep `SMS_MODE=test` and `SMS_TEST_ALLOWLIST=<your own number, e.g. 4477…>` for initial end-to-end verification before setting `SMS_MODE=live` in Vercel production.
5. Seed Boston recurrence rules & holiday overrides via `/admin` and uncomment the daily schedule in `.github/workflows/sync-schedules.yml`.
