# Bin Day — Project Spec, Live State & Roadmap

> Living technical specification and rollout tracker for [`Bilalm354/bin-scraper`](https://github.com/Bilalm354/bin-scraper). Contains zero PII and zero secrets.

## 1. Non-Negotiable Safety & Privacy Rules

1. **Zero unintentional SMS:** Test SMS may **only** be sent to the owner (`07478304740` / `447478304740`). `SMS_MODE` defaults to `dry-run`; `test` enforces `SMS_TEST_ALLOWLIST`; `live` requires `NODE_ENV=production` and is guarded by DB-level uniqueness (`notification_logs_live_sent_unique`).
2. **No anti-bot bypassing:** Never bypass CAPTCHAs or Cloudflare Turnstile (e.g. `BostonBoroughCouncil` is blocked in both TS and `workers/uk_bin_worker.py`). Use deterministic recurrence rules + UK bank holiday overrides.
3. **Zero PII outside Supabase:** Never log names, phones, emails, house numbers, or full postcodes in application logs, Discord notifications, or GitHub Issues (only user IDs, masked tails like `••••4740`, postcode outcodes, and council slugs).
4. **Supabase RLS locked:** All public tables keep Row Level Security enabled with PostgREST `anon` and `authenticated` privileges revoked; access happens strictly server-side over Postgres.

## 2. Architecture & Live State (Snapshot: Dec 10, 2026)

- **Codebase on `main`:** PRs **#9–#12** merged cleanly; legacy workflows (`run-bin-scraper.yml`, `run-new-main.yml`) removed; CI (`CI`, `Sync Bin Schedules`, `AI Issue Triage (Gemini)`) active on `main`.
- **Database (`0001_v2_foundation.sql` applied):**
  - All `8` tables exist with RLS enabled (`users`, `upcoming_collections`, `recurrence_rules`, `holiday_overrides`, `notification_logs`, `feedback_reports`, `sms_verifications`, `sync_runs`).
  - `users."houseNumber"` migrated losslessly from `integer` to `text`.
  - **Session Pooler required:** Direct host (`db.afcoeheaxmbxhrwtsyqn.supabase.co`) is IPv6-only; GitHub Actions, Vercel, and scripts must use the IPv4 Session pooler (`aws-0-eu-west-2.pooler.supabase.com:5432`, user `postgres.afcoeheaxmbxhrwtsyqn`).
- **Backfilled Users (`21` total: `7` active, `14` inactive — `is_active` unchanged):**
  - `20` resolved to real UK council slugs (`21` `address_key` and `manage_token` populated, `0` UPRNs yet).
  - `1` invalid test row (`userId: 20`, invalid postcode `40`, invalid phone).
- **Live Sync Coverage (`--include-inactive` test run, Dec 10, 2026):**
  - **Working (`4` councils, `23` upcoming collections cached):** `st-helens` (`1` active user, `16` dates via Chrome worker), `croydon` (`1` inactive, `2` dates via Chrome), `bury` (`1` inactive, `3` dates), `camden` (`1` inactive, `2` dates via JSON API).
  - **Needs Boston cycle seed (`2` addresses covering `6` active + `1` inactive):** `boston` fails cleanly with `"No active recurrence rules configured"` until bin cycles are entered in `/admin`. Note: daily `07:00 UTC` schedule exits `1` until active Boston rules are added.
  - **Needs free UPRN entry (`9` inactive users across `8` councils):** `south-oxfordshire`, `north-lincolnshire`, `city-of-bristol`, `north-northamptonshire`, `rochdale`, `west-suffolk` (×2), `cheltenham`, `pembrokeshire` fail cleanly with `"UPRN is required"` (`cheltenham` also has an invalid phone).
- **100% Free Stack Choice:** **OS Places API** is excluded from OS Data Hub's £1,000/month free tier (paid Royal Mail PAF data), so `OS_PLACES_API_KEY` stays unset. Users/admin look up free UPRNs via `findmyaddress.co.uk` or council lookups.

## 3. Environment & Secrets Matrix

| Variable | GitHub Actions | Vercel Prod | Current Status & Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required | Required | **GitHub updated** (IPv4 Session pooler). **Vercel needed.** |
| `VOODOO_SMS_API_KEY` | Unused (never send SMS in GHA) | Required | Set in GitHub (Feb 2025); **needs Vercel** (or confirm key). |
| `GEMINI_API_KEY` | Required (`ai-issue-triage.yml`) | Unused | **Needed in GitHub Secrets.** |
| `CRON_SECRET` | Unused | Required | **Auto-generate & push to Vercel.** |
| `OTP_SECRET` | Unused | Required (`NODE_ENV=production`) | **Auto-generate & push to Vercel.** |
| `ADMIN_PASSWORD` | Unused | Required (`/admin`) | **Needed in Vercel.** |
| `NEXT_PUBLIC_APP_URL` | Unused | Required (`https://binday.org`) | Set in Vercel for short `/r/[token]` SMS links. |
| `SMS_MODE` | Keep `dry-run` | `test` → `live` | Start `test` on Vercel; flip to `live` after smoke test. |
| `SMS_TEST_ALLOWLIST` | Unused | `447478304740` | Restricts `test` mode strictly to Bilal's mobile. |
| `DISCORD_SIGNUPS_WEBHOOK_URL` | Unused | Optional | Optional zero-PII sign-up alerts (or keep bot token fallback). |
| `DISCORD_SENT_WEBHOOK_URL` | Unused | Optional | Optional zero-PII sent logs. |
| `DISCORD_TEST_WEBHOOK_URL` | Unused | Optional | Optional dry-run/blocked SMS logs. |
| `DISCORD_ALERTS_WEBHOOK_URL` | Optional | Optional | Optional watchdog/error alerts. |
| `DISCORD_TOKEN` / `DISCORD_NEW_SIGN_UP_CHANNEL_ID` | Set | Optional | Already set in GitHub (Feb 2025). |
| `GITHUB_TOKEN` | Built-in (`GITHUB_TOKEN`) | Optional (PAT with `issues:write`) | Lets `/r/[token]` open zero-PII `inaccurate-report` issues. |
| Legacy unused secrets (`CHANNEL_ID`, `HOUSE_NUMBER`, `POSTCODE`) | — | — | Clean up later from GitHub Secrets. |

## 4. Phase 2 — Go-Live Checklist

1. **Provision remaining secrets into GitHub Secrets & Vercel Production:**
   - Collect `VERCEL_TOKEN` (API access for `api.vercel.com`), `GEMINI_API_KEY`, `VOODOO_SMS_API_KEY` (can also migrate/verify for Vercel), `ADMIN_PASSWORD`, and any optional Discord webhooks / Vercel feedback `GITHUB_TOKEN`.
   - Auto-generate cryptographically random `CRON_SECRET` and `OTP_SECRET`.
   - Set Vercel Production env vars (`SMS_MODE=test`, `SMS_TEST_ALLOWLIST=447478304740`, `NEXT_PUBLIC_APP_URL=https://binday.org`) and trigger/verify deployment.
2. **Seed Boston recurrence rules:** Collect next bin type, next collection date, and interval (typically 14 days alternating) for the 2 active Boston addresses and insert via `/admin` (or SQL).
3. **Run live GitHub Actions checks:**
   - Dispatch `Sync Bin Schedules` (`include_inactive=true`) and verify `boston` + `st-helens` sync cleanly with exit code `0`.
   - Test `AI Issue Triage (Gemini)` on a sample non-PII test issue (then close test issue).
4. **End-to-end test in `SMS_MODE=test` (only `07478304740` allowlisted):**
   - Trigger `/api/cron/send-reminders` with `Bearer $CRON_SECRET`.
   - Test SMS OTP sign-up with `07478304740`, `/r/[token]` portal (pause/resume + wrong-day report), and `/admin` login.
5. **Handle waiting users & bad test data:**
   - Look up free UPRNs for the 9 waiting UPRN users (via free council endpoints/`findmyaddress.co.uk`) and update in `/admin`.
   - Clean up invalid test row (`userId: 20`) and check/remove or fix the invalid Cheltenham phone.
6. **Flip `SMS_MODE=live`** in Vercel Production once Bilal explicitly approves, then selectively activate verified waiting users.

## 5. Phase 3+ — Future Roadmap

- **Free council-native address/UPRN auto-lookup:** Build adapters for council postcode lookup endpoints (starting with the 8 waiting UPRN councils) so residents get 1-click UPRN selection without needing a paid OS Places key.
- **Multi-bin recurrence in public sign-up:** Allow new Boston/recurrence residents to configure alternating bin streams (e.g. Refuse week A + Recycling week B) in one sign-up pass.
- **Waiting-user re-opt-in flow:** Send one explicit confirmation SMS (only when `live` + approved) or email before activating months-old waitlist sign-ups.
- **Admin enhancements:** Per-council delivery metrics, stale-user cleanup button, and test-sync trigger from `/admin`.
- **CI hygiene:** Replace skipped legacy `insertUser.test.ts` with mocked DB unit test and remove unused legacy GitHub secrets (`CHANNEL_ID`, `HOUSE_NUMBER`, `POSTCODE`).
