# Bin Day — Project Spec, Live State & Roadmap

> Living technical specification and rollout tracker for [`Bilalm354/bin-scraper`](https://github.com/Bilalm354/bin-scraper). Contains zero PII and zero secrets.

## 1. Non-Negotiable Safety & Privacy Rules

1. **Zero unintentional SMS:** Test SMS may **only** be sent to the owner's number, which lives only in the `SMS_TEST_ALLOWLIST` environment variable (never in the repo). `SMS_MODE` defaults to `dry-run`; `test` enforces `SMS_TEST_ALLOWLIST`; `live` requires `NODE_ENV=production` and is guarded by DB-level uniqueness (`notification_logs_live_sent_unique`).
2. **No anti-bot bypassing:** Never bypass CAPTCHAs or Cloudflare Turnstile (e.g. `BostonBoroughCouncil` is blocked in both TS and `workers/uk_bin_worker.py`). Use deterministic recurrence rules + UK bank holiday overrides.
3. **Zero PII outside Supabase:** Never log names, phones, emails, house numbers, or full postcodes in application logs, Discord notifications, or GitHub Issues (only user IDs, masked tails like `••••1234`, postcode outcodes, and council slugs).
4. **Supabase RLS locked:** All public tables keep Row Level Security enabled with PostgREST `anon` and `authenticated` privileges revoked; access happens strictly server-side over Postgres.

## 2. Architecture & Live State (Snapshot: Dec 11, 2026)

- **Codebase & Production on `main`:** PRs **#9–#12** merged; Next.js upgraded to `15.5.29` / React `^19.1.10` (`05c53e6`) to resolve Vercel `CVE-2025-66478`; Gemini triage default model updated to `gemini-3.5-flash-lite` (`8377445`). Vercel Production (`www.binday.org`) is live and `READY` in **`SMS_MODE=live`** (`preview` and `development` remain on `SMS_MODE=test` with `SMS_TEST_ALLOWLIST` set to the owner's number).
- **Database (`0001_v2_foundation.sql` applied):**
  - All `8` tables exist with RLS enabled (`users`, `upcoming_collections`, `recurrence_rules`, `holiday_overrides`, `notification_logs`, `feedback_reports`, `sms_verifications`, `sync_runs`).
  - `users."houseNumber"` migrated losslessly from `integer` to `text`.
  - **Session Pooler required:** Direct host (`db.afcoeheaxmbxhrwtsyqn.supabase.co`) is IPv6-only; GitHub Actions, Vercel, and scripts must use the IPv4 Session pooler (`aws-0-eu-west-2.pooler.supabase.com:5432`, user `postgres.afcoeheaxmbxhrwtsyqn`).
- **Active User Roster (`18` total: `17` active across `11` councils, `1` inactive):**
  - Removed invalid test row (`userId: 20`), duplicate inactive Boston row (`userId: 17`), and invalid-phone Cheltenham row (`userId: 23`).
  - `18` users mapped to real UK council slugs (`18` `address_key` and `manage_token` populated; `7` non-CAPTCHA UPRNs resolved automatically via official council APIs).
  - Activated all `10` verified sync-ready waiting users (`userIds: 6, 7, 9, 14, 15, 16, 18, 21, 22, 24`).
- **Boston Deterministic Schedule (`8` active `recurrence_rules` + `3` verified `holiday_overrides`):**
  - Seeded `4` streams across the `2` active Boston addresses: `Green Refuse Bin` (`14`d from `2025-09-15`), `Blue Recycling Bin` (`28`d from `2025-09-22`), `Purple-lidded Paper/Card Bin` (`28`d from `2025-10-06`), and `Food Waste Caddy` (`7`d from `2026-10-19`).
  - Seeded Christmas 2026 / New Year 2027 `holiday_overrides` per Boston Borough Council notice (`2026-12-25` Green → `2026-12-28`, `2026-12-28` Purple → `2026-12-29`, `2027-01-01` unchanged). Daily sync checks GOV.UK bank holidays 14 days ahead and raises a GitHub Issue + Discord alert when a new holiday needs confirmation.
- **Live Sync Coverage (Active-only `Sync Bin Schedules` exit `0`, `0` failures, Dec 11, 2026):**
  - **Active & Working (`11` councils, `13` addresses, `17` active users):**
    - `boston` (`6` active users across `2` addresses via `recurrence` rules + holiday overrides)
    - `st-helens` (`1` active user via Chrome worker)
    - `bury` (`1` active user), `camden` (`1` via JSON API), `city-of-bristol` (`1`), `croydon` (`1` via Chrome), `north-lincolnshire` (`1`), `north-northamptonshire` (`1`), `pembrokeshire` (`1`), `south-oxfordshire` (`1`), `west-suffolk` (`2`)
  - **Still Inactive / Waiting (`1` user):**
    - `rochdale` (`userId: 19`): public AchieveService LLPG lookup (`689de2aea6584`) returned `32` properties for the stored postcode, none matching the legacy `houseNumber` (all postcode entries are 2+ digit odd numbers above the stored single-digit value). Kept `is_active=false` until the resident's exact house number/street is confirmed in `/admin`.
- **100% Free Stack Choice:** **OS Places API** is excluded from OS Data Hub's £1,000/month free tier (paid Royal Mail PAF data), so `OS_PLACES_API_KEY` stays unset. Free, non-CAPTCHA official council endpoints (`city-of-bristol` Azure LLPG, `south-oxfordshire` AddressSearch, `north-northamptonshire` premiselist, `pembrokeshire` searchaddresses, `m.northlincs.gov.uk/findlocation`, `westsuffolk-self.achieveservice.com` `5e74ddff597c3`) resolved `7` UPRNs automatically.

## 3. Environment & Secrets Matrix

| Variable | GitHub Actions | Vercel Prod | Current Status & Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required | Required | **GitHub & Vercel verified** (IPv4 Session pooler). |
| `VOODOO_SMS_API_KEY` | Unused (never send SMS in GHA) | Required | **GitHub & Vercel verified**. |
| `GEMINI_API_KEY` | Required (`ai-issue-triage.yml`) | Unused | **GitHub Secret set & verified** (`gemini-3.5-flash-lite`). |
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
| `GITHUB_TOKEN` | Built-in (`GITHUB_TOKEN`) | **Required** (fine-grained PAT on this repo: `Actions: Read and write`, `Issues: Read and write`) | Lets Vercel Cron (`/api/cron/trigger-sync`, 05:15 + 15:45 UTC) start the `Sync Bin Schedules` workflow on time, and lets `/r/[token]` open zero-PII `inaccurate-report` issues. GitHub's own schedule (06:17 + 16:43 UTC) is a backup that skips itself when a sync already ran in the last 5 hours. |
| Legacy unused secrets (`CHANNEL_ID`, `HOUSE_NUMBER`, `POSTCODE`) | — | — | Clean up later from GitHub Secrets. |

## 4. Phase 2 — Go-Live Checklist

1. **Provision remaining secrets into GitHub Secrets & Vercel Production:** **Done** (`GEMINI_API_KEY` in GitHub Secrets; `CRON_SECRET`, `OTP_SECRET`, `ADMIN_PASSWORD` encrypted on Vercel; `SMS_MODE=live` on Production / `test` on Preview & Dev, `SMS_TEST_ALLOWLIST` = owner's number, `NEXT_PUBLIC_APP_URL=https://binday.org`).
2. **Seed Boston recurrence rules & holiday overrides:** **Done** (`8` recurrence rules across both active addresses + `3` verified Christmas 2026 / New Year 2027 holiday overrides).
3. **Run live GitHub Actions checks:** **Done** (`Sync Bin Schedules` verified across all `11` active councils with exit `0`; `AI Issue Triage (Gemini)` triaged test issue `#13` on `gemini-3.5-flash-lite` and issue was closed).
4. **End-to-end test in `SMS_MODE=test` (only the owner's number allowlisted):** **Done** (`/api/cron/send-reminders` sent `1` SMS to the owner and blocked `4` others; SMS OTP allowlist/delivery + `PE21 8QR` lookup verified; `/r/[token]` pause/resume/feedback verified; `/admin` login & dashboard verified).
5. **Handle waiting users & bad test data:** **Done (`17/18` active; `1` needs house confirmation)** — Deleted `IDs 17, 20, 23`; resolved `7` UPRNs automatically (`city-of-bristol`, `south-oxfordshire`, `north-northamptonshire`, `pembrokeshire`, `north-lincolnshire`, `west-suffolk` ×2) via official non-CAPTCHA endpoints and activated all `10` verified sync-ready users (`IDs 6, 7, 9, 14, 15, 16, 18, 21, 22, 24`). Only `rochdale` (`userId: 19`) remains inactive because its stored legacy `houseNumber` did not match any property in Rochdale's LLPG for that postcode.
6. **Flip `SMS_MODE=live` & go live:** **Done** — Set `SMS_MODE=live` on Vercel Production only (`preview`/`development` remain `test`), redeployed `www.binday.org` (`READY`), and verified active-only `Sync Bin Schedules` exited `0` (`failureCount: 0`). First live reminder batch targets Mon `2026-12-14` Boston collections on Sun `2026-12-13` at `18:30 UTC`.

## 5. Phase 3+ — Future Roadmap

- **Free council-native address/UPRN auto-lookup:** Build adapters for council postcode lookup endpoints (`city-of-bristol`, `north-lincolnshire`, `north-northamptonshire`, `pembrokeshire`, `rochdale`, `south-oxfordshire`, `west-suffolk`) so residents get 1-click UPRN selection without needing a paid OS Places key (and optionally confirm `userId: 19` Rochdale address via `/admin`).
- **Multi-bin recurrence in public sign-up:** Allow new Boston/recurrence residents to configure alternating bin streams (e.g. Refuse week A + Recycling week B) in one sign-up pass.
- **Waiting-user re-opt-in flow:** Optional confirmation SMS/email workflow for any future manually queued sign-ups requiring address confirmation.
- **Admin enhancements:** Per-council delivery metrics, stale-user cleanup button, and test-sync trigger from `/admin`.
- **CI hygiene:** Replace skipped legacy `insertUser.test.ts` with mocked DB unit test and remove unused legacy GitHub secrets (`CHANNEL_ID`, `HOUSE_NUMBER`, `POSTCODE`).
