# Bin Day — Project Spec, Live State & Roadmap

> Living technical specification and rollout tracker for [`Bilalm354/bin-scraper`](https://github.com/Bilalm354/bin-scraper). Contains zero PII and zero secrets.

## 1. Non-Negotiable Safety & Privacy Rules

1. **Zero unintentional SMS:** Test SMS may **only** be sent to the owner (`07478304740` / `447478304740`). `SMS_MODE` defaults to `dry-run`; `test` enforces `SMS_TEST_ALLOWLIST`; `live` requires `NODE_ENV=production` and is guarded by DB-level uniqueness (`notification_logs_live_sent_unique`).
2. **No anti-bot bypassing:** Never bypass CAPTCHAs or Cloudflare Turnstile (e.g. `BostonBoroughCouncil` is blocked in both TS and `workers/uk_bin_worker.py`). Use deterministic recurrence rules + UK bank holiday overrides.
3. **Zero PII outside Supabase:** Never log names, phones, emails, house numbers, or full postcodes in application logs, Discord notifications, or GitHub Issues (only user IDs, masked tails like `••••4740`, postcode outcodes, and council slugs).
4. **Supabase RLS locked:** All public tables keep Row Level Security enabled with PostgREST `anon` and `authenticated` privileges revoked; access happens strictly server-side over Postgres.

## 2. Architecture & Live State (Snapshot: Dec 11, 2026)

- **Codebase & Production on `main`:** PRs **#9–#12** merged; Next.js upgraded to `15.5.29` / React `^19.1.10` (`05c53e6`) to resolve Vercel `CVE-2025-66478`; Gemini triage default model updated to `gemini-3.5-flash-lite` (`8377445`). Vercel Production (`www.binday.org`) is live and `READY` in `SMS_MODE=test`.
- **Database (`0001_v2_foundation.sql` applied):**
  - All `8` tables exist with RLS enabled (`users`, `upcoming_collections`, `recurrence_rules`, `holiday_overrides`, `notification_logs`, `feedback_reports`, `sms_verifications`, `sync_runs`).
  - `users."houseNumber"` migrated losslessly from `integer` to `text`.
  - **Session Pooler required:** Direct host (`db.afcoeheaxmbxhrwtsyqn.supabase.co`) is IPv6-only; GitHub Actions, Vercel, and scripts must use the IPv4 Session pooler (`aws-0-eu-west-2.pooler.supabase.com:5432`, user `postgres.afcoeheaxmbxhrwtsyqn`).
- **Cleaned User Roster (`18` total: `7` active, `11` inactive — `is_active` unchanged):**
  - Removed invalid test row (`userId: 20`), duplicate inactive Boston row (`userId: 17`), and invalid-phone Cheltenham row (`userId: 23`).
  - `18` users mapped to real UK council slugs (`18` `address_key` and `manage_token` populated; `4` non-CAPTCHA waiting UPRNs resolved automatically).
- **Boston Deterministic Schedule (`8` active `recurrence_rules` + `3` verified `holiday_overrides`):**
  - Seeded `4` streams across the `2` active Boston addresses: `Green Refuse Bin` (`14`d from `2025-09-15`), `Blue Recycling Bin` (`28`d from `2025-09-22`), `Purple-lidded Paper/Card Bin` (`28`d from `2025-10-06`), and `Food Waste Caddy` (`7`d from `2026-10-19`).
  - Seeded Christmas 2026 / New Year 2027 `holiday_overrides` per Boston Borough Council notice (`2026-12-25` Green → `2026-12-28`, `2026-12-28` Purple → `2026-12-29`, `2027-01-01` unchanged).
- **Live Sync Coverage (`Sync Bin Schedules --include-inactive` exit `0`, Dec 11, 2026):**
  - **Working (`9` councils, `50` upcoming collections cached):**
    - Active: `boston` (`6` active users across `2` addresses, `12` dates), `st-helens` (`1` active user, `16` dates via Chrome worker).
    - Inactive & sync-ready (`7` waiting users): `bury` (`3` dates), `camden` (`2` dates via JSON API), `city-of-bristol` (`2` dates), `croydon` (`2` dates via Chrome), `north-northamptonshire` (`10` dates), `pembrokeshire` (`1` date), `south-oxfordshire` (`2` dates).
  - **Needs manual UPRN entry (`4` inactive users across `3` councils — CAPTCHA/WAF-gated, never bypassed):** `north-lincolnshire` (`userId: 16`), `rochdale` (`userId: 19`), `west-suffolk` (`userIds: 21, 22`).
- **100% Free Stack Choice:** **OS Places API** is excluded from OS Data Hub's £1,000/month free tier (paid Royal Mail PAF data), so `OS_PLACES_API_KEY` stays unset. Non-CAPTCHA council endpoints resolved `4` UPRNs automatically; remaining CAPTCHA/WAF-gated properties can use manual `findmyaddress.co.uk` lookup via `/admin`.

## 3. Environment & Secrets Matrix

| Variable | GitHub Actions | Vercel Prod | Current Status & Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required | Required | **GitHub & Vercel verified** (IPv4 Session pooler). |
| `VOODOO_SMS_API_KEY` | Unused (never send SMS in GHA) | Required | **GitHub & Vercel verified** (tested live in `test` mode). |
| `GEMINI_API_KEY` | Required (`ai-issue-triage.yml`) | Unused | **GitHub Secret set & verified** (`gemini-3.5-flash-lite`). |
| `CRON_SECRET` | Unused | Required | **Auto-generated & encrypted on Vercel** (verified `401`/`200`). |
| `OTP_SECRET` | Unused | Required (`NODE_ENV=production`) | **Auto-generated & encrypted on Vercel** (verified live OTP). |
| `ADMIN_PASSWORD` | Unused | Required (`/admin`) | **Auto-generated & encrypted on Vercel** (verified `/admin` login). |
| `NEXT_PUBLIC_APP_URL` | Unused | Required (`https://binday.org`) | **Set on Vercel** (`https://binday.org`, verified in SMS links). |
| `SMS_MODE` | Keep `dry-run` | `test` → `live` | **Set to `test` on Vercel**; awaiting explicit approval for `live`. |
| `SMS_TEST_ALLOWLIST` | Unused | `447478304740` | **Set on Vercel**; verified blocking non-allowlisted numbers. |
| `DISCORD_SIGNUPS_WEBHOOK_URL` | Unused | Optional | Optional webhook override (bot token fallback active). |
| `DISCORD_SENT_WEBHOOK_URL` | Unused | Optional | Optional zero-PII sent logs. |
| `DISCORD_TEST_WEBHOOK_URL` | Unused | Optional | Optional dry-run/blocked SMS logs. |
| `DISCORD_ALERTS_WEBHOOK_URL` | Optional | Optional | Optional watchdog/error alerts. |
| `DISCORD_TOKEN` / `DISCORD_NEW_SIGN_UP_CHANNEL_ID` | Set | Set | Set in GitHub & Vercel Production. |
| `GITHUB_TOKEN` | Built-in (`GITHUB_TOKEN`) | Optional (PAT with `issues:write`) | Lets `/r/[token]` open zero-PII `inaccurate-report` issues. |
| Legacy unused secrets (`CHANNEL_ID`, `HOUSE_NUMBER`, `POSTCODE`) | — | — | Clean up later from GitHub Secrets. |

## 4. Phase 2 — Go-Live Checklist

1. **Provision remaining secrets into GitHub Secrets & Vercel Production:** **Done** (`GEMINI_API_KEY` in GitHub Secrets; `CRON_SECRET`, `OTP_SECRET`, `ADMIN_PASSWORD` encrypted on Vercel; `SMS_MODE=test`, `SMS_TEST_ALLOWLIST=447478304740`, `NEXT_PUBLIC_APP_URL=https://binday.org` active on Vercel Production).
2. **Seed Boston recurrence rules & holiday overrides:** **Done** (`8` recurrence rules across both active addresses + `3` verified Christmas 2026 / New Year 2027 holiday overrides).
3. **Run live GitHub Actions checks:** **Done** (`Sync Bin Schedules --include-inactive` exited `0` with `9` councils syncing cleanly; `AI Issue Triage (Gemini)` triaged test issue `#13` on `gemini-3.5-flash-lite` and issue was closed).
4. **End-to-end test in `SMS_MODE=test` (only `07478304740` allowlisted):** **Done** (`/api/cron/send-reminders` sent `1` SMS to `••••4740` and blocked `4` others; SMS OTP allowlist/delivery + `PE21 8QR` lookup verified; `/r/[token]` pause/resume/feedback verified; `/admin` login & dashboard verified).
5. **Handle waiting users & bad test data:** **Done (partial on CAPTCHA-gated councils)** — Deleted `IDs 17, 20, 23`; resolved `4` non-CAPTCHA UPRNs automatically (`city-of-bristol`, `south-oxfordshire`, `north-northamptonshire`, `pembrokeshire`); `4` CAPTCHA/WAF-gated inactive users (`north-lincolnshire`, `rochdale`, `west-suffolk` ×2) remain inactive until manual UPRN lookup.
6. **Flip `SMS_MODE=live`** in Vercel Production once Bilal explicitly approves, then selectively activate verified waiting users.

## 5. Phase 3+ — Future Roadmap

- **Free council-native address/UPRN auto-lookup:** Build adapters for council postcode lookup endpoints (starting with the working non-CAPTCHA councils: `city-of-bristol`, `north-northamptonshire`, `pembrokeshire`, `south-oxfordshire`) so residents get 1-click UPRN selection without needing a paid OS Places key.
- **Multi-bin recurrence in public sign-up:** Allow new Boston/recurrence residents to configure alternating bin streams (e.g. Refuse week A + Recycling week B) in one sign-up pass.
- **Waiting-user re-opt-in flow:** Send one explicit confirmation SMS (only when `live` + approved) or email before activating months-old waitlist sign-ups.
- **Admin enhancements:** Per-council delivery metrics, stale-user cleanup button, and test-sync trigger from `/admin`.
- **CI hygiene:** Replace skipped legacy `insertUser.test.ts` with mocked DB unit test and remove unused legacy GitHub secrets (`CHANNEL_ID`, `HOUSE_NUMBER`, `POSTCODE`).
