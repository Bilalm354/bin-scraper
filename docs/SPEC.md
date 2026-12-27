# Bin Day — Project Spec, Live State & Roadmap

> Living technical specification and rollout tracker for [`Bilalm354/bin-scraper`](https://github.com/Bilalm354/bin-scraper). Contains zero PII and zero secrets.

## 1. Non-Negotiable Safety & Privacy Rules

1. **Zero unintentional SMS:** Test SMS may **only** be sent to the owner's number, which lives only in the `SMS_TEST_ALLOWLIST` environment variable (never in the repo). `SMS_MODE` defaults to `dry-run`; `test` enforces `SMS_TEST_ALLOWLIST`; `live` requires `NODE_ENV=production` and is guarded by DB-level uniqueness (`notification_logs_live_sent_unique`).
2. **Zero PII outside Supabase:** Never log names, phones, emails, house numbers, or full postcodes in application logs, Discord notifications, or GitHub Issues (only user IDs, masked tails like `••••1234`, postcode outcodes, and council slugs).
3. **Supabase RLS locked:** All public tables keep Row Level Security enabled with PostgREST `anon` and `authenticated` privileges revoked; access happens strictly server-side over Postgres.

## 2. Architecture & Live State (Snapshot: Dec 16, 2026)

- **Codebase & Production on `main`:** PRs **#20–#22, #24** merged cleanly; Next.js `15.5.29` / React `^19.1.10` deployed on `www.binday.org` (`READY` in **`SMS_MODE=live`**; `preview` and `development` remain on `SMS_MODE=test` with `SMS_TEST_ALLOWLIST` set to the owner's number).
- **Reliability & Safety Guardrails (PRs #20–#22, #24):**
  - **2-segment GSM-7 SMS (`<= 306` septets):** Long multi-bin council reminders fit cleanly without abrupt 1-segment truncation while capping cost at 2 segments.
  - **Immutable SMS stats & same-day cache retention:** `notification_logs.bin_count` snapshots delivered bin counts at send time so homepage stats stay accurate even when `upcoming_collections` rows age out; `syncSchedules.ts` retains today's collection row (`> todayStr` purge) until the next UK day.
  - **Atomic live SMS claim & active signup deduplication:** Migration `0002_reliability_and_stats.sql` enforces DB-level uniqueness on both live reminder delivery (`notification_logs_live_sent_unique` across `'sending'` and `'sent'`) and active `(phone, address_key)` pairs (`users_active_phone_address_uidx`), allowing multiple addresses per household phone while rejecting duplicate signups for the same address.
  - **Sync resilience & Node 24 workflows:** Backup GitHub Actions schedule guard widened from `5` to `10` hours; recovered `dedup:sync:<council>` issues auto-close after `2` consecutive `ok` runs across all active addresses for that council; newly opened sync issues run `.github/scripts/gemini-triage.mjs` inline; CI, Sync, and Triage workflows run on `@v7` actions (Node 24).
  - **Observability & testing hygiene:** `@vercel/analytics` mounted in `app/layout.tsx`, zero-PII **Recent SMS Reminders** and **Upcoming Cached Collections** cards added to `/admin`, dead legacy helpers removed, and mocked unit coverage enabled for `insertUser.test.ts` (`0` skipped suites).
- **Database (`0001_v2_foundation.sql` + `0002_reliability_and_stats.sql` + `0003_bot_check_blocks.sql` + `0004_visit_sources.sql` applied):**
  - All `10` tables exist with RLS enabled (`bot_check_blocks`, `site_visits`, `users`, `upcoming_collections`, `recurrence_rules`, `holiday_overrides`, `notification_logs`, `feedback_reports`, `sms_verifications`, `sync_runs`).
  - **Session Pooler required:** Direct host (`db.afcoeheaxmbxhrwtsyqn.supabase.co`) is IPv6-only; GitHub Actions, Vercel, and scripts must use the IPv4 Session pooler (`aws-0-eu-west-2.pooler.supabase.com:5432`, user `postgres.afcoeheaxmbxhrwtsyqn`).
- **Active User Roster (`21` total: `21/21` active across `14` councils and `16` unique addresses):**
  - `boston` (`7` active users across `2` addresses via `recurrence` rules + holiday overrides)
  - `rochdale` (`1` active user across `1` address via `recurrence` rules + holiday overrides; AchieveService returns CloudFront 403 from cloud IPs including Vercel `lhr1`)
  - `west-suffolk` (`2` active users)
  - `mole-valley` (`1` active user; read directly from the council feed by `lib/councils/moleValleyFeed.ts`, because the library only sees the first 10 homes in a postcode and the council omits its intermediate TLS certificate, which we supply)
  - `bury` (`1`), `camden` (`1` via JSON API), `city-of-bristol` (`1`), `croydon` (`1` via Chrome), `leicester` (`1`, verified Dec 13 & activated via `biffaleicester.co.uk` `get_uprn_api`), `north-lincolnshire` (`1`), `north-northamptonshire` (`1`), `pembrokeshire` (`1`), `south-oxfordshire` (`1`), `st-helens` (`1` via Chrome worker).
- **Boston Deterministic Schedule (`8` active `recurrence_rules` across `2` addresses + `3` verified `holiday_overrides`):**
  - Confirmed 3-weekly `21d` refuse/recycling rotation + weekly `7d` food caddy: `Green Refuse Bin` (`21`d, anchor `2026-12-21`), `Blue Recycling Bin` (`21`d, anchor `2026-12-14`), `Purple-lidded Paper/Card Bin` (`21`d, anchor `2026-12-28`), and `Food Waste Caddy` (`7`d, anchor `2026-10-19`).
  - Verified Christmas 2026 / New Year 2027 `holiday_overrides` per Boston Borough Council notice: Fri `2026-12-25` Green Refuse Bin → Mon `2026-12-28`; Mon `2026-12-28` Purple-lidded Paper/Card Bin → Tue `2026-12-29` (`Food Waste Caddy` stays Mon `2026-12-28`); Fri `2027-01-01` unchanged. Daily sync checks GOV.UK bank holidays 14 days ahead and raises a GitHub Issue + Discord alert when a new holiday needs confirmation.
- **Rochdale Deterministic Schedule (`4` active `recurrence_rules` across `1` address + `2` verified `holiday_overrides`):**
  - Switched from `ukbcd` to `recurrence` (Dec 2026) after AchieveService began returning CloudFront `403` from both GitHub Actions and Vercel `lhr1`. Derived from 6 consecutive verified Tuesday collections (`2026-12-15` through `2027-01-19`): `Food and Garden` (`7`d, anchor `2026-12-15`), `Glass and Bottles` (`21`d, anchor `2026-12-15`), `General Waste` (`21`d, anchor `2026-12-22`), and `Paper and Cardboard` (`21`d, anchor `2026-12-29`).
  - Verified Christmas 2026 / New Year 2027 `holiday_overrides` per `rochdale.gov.uk`: Fri `2026-12-25` → Mon `2026-12-28`; Fri `2027-01-01` → Mon `2027-01-04` (Tuesday collections unchanged).
- **100% Free Stack Choice & Address/UPRN Lookup (`7` working free council adapters + fallback):**
  - **OS Places API** remains excluded from OS Data Hub's free tier, so `OS_PLACES_API_KEY` stays unset.
  - Built-in free, non-CAPTCHA council postcode adapters cover `7` councils: `city-of-bristol`, `leicester`, `mole-valley`, `north-lincolnshire`, `north-northamptonshire`, `pembrokeshire`, and `south-oxfordshire`.
  - The `rochdale` and `west-suffolk` AchieveService adapters are disabled (`BLOCKED_ADDRESS_ADAPTER_SLUGS`) because their `achieveservice.com` portals return CloudFront `403` from cloud IPs (`lhr1` and GitHub Actions). Sign-up falls back to manual `findmyaddress.co.uk` UPRN guidance for `west-suffolk` and manual calendar setup for `rochdale`, just like other councils requiring manual UPRN entry.

## 3. Environment & Secrets Matrix

| Variable | GitHub Actions | Vercel Prod | Current Status & Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required | Required | **GitHub & Vercel verified** (IPv4 Session pooler). |
| `VOODOO_SMS_API_KEY` | Unused (never send SMS in GHA) | Required | **GitHub & Vercel verified**. |
| `GEMINI_API_KEY` | Required (`ai-issue-triage.yml` + inline in `sync-schedules.yml`) | Unused | **GitHub Secret set & verified** (`gemini-3.5-flash-lite`). |
| `CRON_SECRET` | Unused | Required | **Auto-generated & encrypted on Vercel** (verified `401`/`200`). |
| `OTP_SECRET` | Unused | Required (`NODE_ENV=production`) | **Auto-generated & encrypted on Vercel** (verified live OTP). |
| `ADMIN_PASSWORD` | Unused | Required (`/admin`) | **Auto-generated & encrypted on Vercel** (verified `/admin` login). |
| `NEXT_PUBLIC_APP_URL` | Unused | Required (`https://binday.org`) | **Set on Vercel** (`https://binday.org`, verified in SMS links). |
| `SMS_MODE` | Keep `dry-run` | `live` | **`live` on Vercel Production**; Preview & Development stay on `test`. |
| `SMS_TEST_ALLOWLIST` | Unused | Owner's number (E.164, no `+`) | **Set on Vercel** (enforced whenever `SMS_MODE=test`). |
| `DISCORD_SIGNUPS_WEBHOOK_URL` | Unused | Optional | Optional webhook override (bot token fallback active). |
| `DISCORD_SENT_WEBHOOK_URL` | Unused | Optional | Optional zero-PII sent logs. |
| `DISCORD_TEST_WEBHOOK_URL` | Unused | Optional | Optional dry-run/blocked SMS logs. |
| `DISCORD_ALERTS_WEBHOOK_URL` / `DISCORD_ALERTS_CHANNEL_ID` | Optional | Optional | Optional. If neither is set, the bot uses the sign-up channel's server: it posts to an existing `#alerts`-like channel, else creates `#bin-alerts` (needs Manage Channels), else posts to the sign-up channel with an `[ALERT]` prefix. Sync results also appear as a job summary and annotations on each Actions run. |
| `DISCORD_TOKEN` / `DISCORD_NEW_SIGN_UP_CHANNEL_ID` | Set | Set | Set in GitHub & Vercel Production. |
| `GITHUB_TOKEN` | Built-in (`GITHUB_TOKEN`) | **Required** (fine-grained PAT on this repo: `Actions: Read and write`, `Issues: Read and write`) | Lets Vercel Cron (`/api/cron/trigger-sync`, 05:15 + 15:45 UTC) start `Sync Bin Schedules` on time, and lets `/r/[token]` open zero-PII `inaccurate-report` issues. GitHub's own schedule (06:17 + 16:43 UTC) is a backup that skips itself if a run succeeded or is running in the last 10 hours. |

## 4. Phase 2 — Go-Live Checklist (Complete)

1. **Provision secrets into GitHub Secrets & Vercel Production:** **Done**
2. **Seed Boston recurrence rules (`21d` / `7d`) & Christmas 2026 / New Year 2027 holiday overrides:** **Done**
3. **Verify live GitHub Actions `Sync Bin Schedules` across all `13` active councils & inline Gemini triage:** **Done** (`0` failures on Dec 16 `main` run; `#15` & `#17` auto-closed).
4. **End-to-end verification in `SMS_MODE=test` & `SMS_MODE=live`:** **Done** (`14/14` live reminders delivered Dec 11–15 with `0` Vercel runtime errors).
5. **Activate all verified waiting users (`20/20` active):** **Done** (`rochdale` `#19`, `boston` `#25`, and `leicester` `#26` active and syncing).
6. **Reliability, observability & CI/housekeeping hardening (PRs #20–#22, #24 + migration `0002`):** **Done**

## 5. Phase 3+ — Future Roadmap

- **Every council, driven by sign-ups:** Anyone in the UK can sign up. People we cannot text yet are saved as "Setting up" (`is_active = false`, `unsubscribed_at` null), and each new council is investigated from there.
- **Additional council-native address/UPRN adapters:** Expand beyond the `8` current free adapters whenever new sign-ups land in councils that lack a free JSON postcode endpoint.
- **Multi-bin recurrence in public sign-up:** Allow new Boston/recurrence residents to configure alternating bin streams (e.g. 3-weekly Refuse/Recycling + weekly Food Caddy) in one sign-up pass.
- **Admin enhancements:** Manual test-sync trigger button and expired/unverified signup pruning from `/admin`.
