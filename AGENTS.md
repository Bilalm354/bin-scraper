# AGENTS.md

Guidance for Claude Code and other coding agents working in this repository.
The living project spec is `docs/SPEC.md`. Read it before changing sync, SMS, or secrets code.

## What this repo is

Bin Day (binday.org): a service that texts UK households the night before their bin collection.

- `next-app/`: Next.js 15 app (App Router), deployed on Vercel. Contains the web pages, sign-up flow, admin dashboard, reminder cron, and the schedule-sync script.
- `workers/`: Python worker (`uk_bin_worker.py`) that wraps the `uk-bin-collection` library for councils that need a browser. Pinned in `workers/requirements.txt`.
- `.github/workflows/`: CI, the daily schedule sync, and AI issue triage.
- `docs/SPEC.md`: safety rules, environment matrix, and live rollout state.

## Commands

Run from `next-app/` unless noted. Use yarn (the lockfile is `yarn.lock`).

```bash
yarn install --frozen-lockfile
yarn typecheck          # tsc --noEmit
yarn lint
yarn test               # jest, *.test.ts
yarn build
yarn sync:schedules     # needs DATABASE_URL; SELENIUM_REMOTE_URL for browser councils
yarn db:push            # drizzle-kit push, local dev DB
```

From the repo root:

```bash
python3 -m unittest discover -s workers
node --test .github/scripts/gemini-triage.test.mjs
```

CI (`.github/workflows/ci.yml`) runs typecheck, lint, Jest, the Python tests, the Gemini script tests, and the Next.js build. A change is not done until these pass locally or in CI.

## Non-negotiable rules

These come from `docs/SPEC.md` section 1. Do not weaken them.

1. **No unintended SMS.** `SMS_MODE` is `dry-run`, `test`, or `live`. `test` only sends to `SMS_TEST_ALLOWLIST`. Never send real SMS from GitHub Actions. Never call the SMS provider from a script or test.
2. **No PII outside the database.** Application logs, Discord messages, and GitHub issues may contain only user IDs, council slugs, postcode outcodes, and masked numbers. Never log names, full phone numbers, emails, house numbers, or full postcodes. Drizzle puts query parameters in its error messages, so `db/redactQueryErrors.ts` strips them. Keep it in place, and extend it before using `db.transaction()`.
3. **Row Level Security stays on.** Every public table has RLS enabled, and `anon` and `authenticated` have no privileges. All access goes through the server.

## Who can sign up

Everyone in the UK. Never block or discourage a sign-up because of its council.

- If we can get the dates, the user is activated at sign-up.
- If not (unknown council, or a UPRN or calendar dates are missing), they are saved with `is_active = false` and `unsubscribed_at` null. The site calls this "Setting up", not "Paused". Investigate the council, then activate them.
- Each waiting sign-up opens or comments on one `council-request` issue per council (`lib/github/reportPendingCouncil.ts`). The repo is public, so issues hold only the council and user ID.
- The site must say plainly that texts start once the council is working. Do not promise instant setup.
- Sign-up codes are limited to 3 an hour per phone, and 100 an hour and 300 a day in total (`lib/auth/otpLimits.ts`). Each code is a paid text, so keep a daily limit. Reaching a total limit posts a Discord alert, and `/admin` shows the counts.
- Vercel BotID (Basic, free, no keys) runs before a code is sent (`lib/auth/isLikelyBot.ts`). `lib/auth/botCheckPaths.ts` must list every page the sign-up form is on, or every real visitor there is blocked (a test checks this). `curl` and localhost cannot prove it works: test in a real browser on a Vercel deployment.
- Blocked attempts are saved in `bot_check_blocks` (time only) and shown in `/admin`. The 10th in an hour posts a Discord alert (`lib/auth/botCheckBlocks.ts`).
- Sign-up does not ask for an email address. Old values were deleted in Dec 2026; leave `email_address` empty.

## Council pages and sharing

- `/bins/<slug>` pages, the homepage area list and the sitemap all come from `next-app/lib/councils/councilPages.ts`. **When a council goes live, add it there.** The list is hand-written on purpose: never build a public page from a household's rows.
- Holiday changes and collection frequencies on those pages live in `next-app/lib/councils/councilFacts.ts`, copied by hand from the council's own site with its link and the date checked. They hide themselves after `showUntil`. They do not change any text: reminders use `holiday_overrides`.
- "Tell a neighbour" (`components/ShareWithNeighbour.tsx`) is on the portal, the sign-up success screen and council pages. Keep it out of the SMS: we promise no marketing texts, and it adds segments. It must only share public pages, never a `/r/` link.
- `lib/analytics/analyticsUrl.ts` removes `/r/` tokens before a visit is counted, and counts shared links under `/shared`.
- `/api/stats` returns the live council count and the number of reminder texts sent, cached for an hour. The owner's portfolio (`Bilalm354/portfolio-4`) reads it, so keep the `councils` and `reminders` fields. Never add anything that is not already public on the homepage.

## Reminder texts

- `lib/reminders/movedCollections.ts` compares the dates with the address's usual weekday and decides what to text about tomorrow: the normal reminder, one flagged "not the usual Fri", one naming bins that moved, or "No collection tomorrow" with the real date.
- A "No collection tomorrow" text is logged under tomorrow's date with `bin_count` 0. Never log it under the real date: the one-text-per-date rule would then block the real reminder.
- **Never state a date nobody has confirmed.** `lib/schedules/unsureDates.ts` spots them, and the text says the date "may change for the bank holiday" with the council link.
- An override with `verified_at` null is unconfirmed. Use it when a council gives a range ("Tue 29 Dec to Sat 2 Jan"): dates stay put and the text says they may change. Confirm it only from the council's address checker, not from its general notice. In Dec 2026 we stored the first day of a range as fact and Boston was nearly told the wrong day.
- Overrides cover a whole council. If homes there move to different days, this cannot express it.
- Texts link to the council's checker through `/c/<slug>`, which redirects to `checkUrl` in `councilFacts.ts`. Council addresses are too long to put in a text. Keep `checkUrl` a page that works all year.
- Keep the wording in `sampleReminder.ts` the same as the real text (a test checks this).

### How the texts are sent

- `/api/cron/send-reminders` runs at 18:30 UTC, and Vercel may start it up to an hour late. Both reminder routes allow 60 seconds, and three texts go out at once. In Jan 2027 the default 10-second limit cut off a run of nine.
- `/api/cron/retry-reminders` runs at 20:00 UTC and texts only people the first run missed. It first asks VoodooSMS about the evening's texts, and texts people once more if theirs is reported as not delivered. It does that by marking the first text `failed`, which frees the one-text-per-date rule. Never resend for any other status, or more than once. A text stuck on `sending` is reported to Discord and never resent, because it may have arrived.
- The retry run then checks the VoodooSMS balance (`functions/smsBalance.ts`) and posts a Discord alert below `LOW_SMS_CREDITS` or `LOW_SMS_DAYS`. `lib/credits/daysLeft.ts` estimates the days from upcoming collections and recent texts, assuming one credit for each SMS part. Running out also posts an alert at once, from reminders and from sign-up codes.
- `/api/cron/morning-checks` runs at 07:00 UTC. It asks VoodooSMS whether recent texts arrived, saves it in `notification_logs.delivery_status`, and alerts Discord about any that did not. Texts are checked for 7 days. It reads the list of recent texts and matches by message ID, because on 2 Jan 2027 VoodooSMS refused every lookup by ID with HTTP 400. Esendex now runs VoodooSMS; the old API address and key still work. `lib/deliveries/failingNumbers.ts` then flags anyone whose last 3 reminders all failed to arrive, in Discord and `/admin`. It never pauses them: the owner decides. On Mondays it also posts a weekly summary (`lib/reports/weeklySummary.ts`), which counts reminders, not attempts.

### Errors

- Use `await logError(msg, error, { userId })` (`lib/errors/logError.ts`), not `console.error`. Vercel keeps logs for an hour, so this also saves a redacted copy in `app_errors` for 30 days, shown in `/admin`. `instrumentation.ts` saves uncaught errors. A function killed by its time limit saves nothing.
- Never pass a real `/r/` path, phone number or address to it. `redactText.ts` is the safety net, not the plan.

## Where visitors come from

- `binday.org/linkedin` and the other short links are listed in `SHORT_LINK_SOURCES` (`lib/visits/visitSource.ts`). Each redirects to `/?ref=<name>`. To add one, add its name there. Any `?ref=` or `utm_source` tag also works.
- `components/VisitTracker.tsx` posts one anonymous visit to `/api/visit`, saved in `site_visits`. It skips bots, previews, reloads, `/r/`, `/admin` and signed-in admins. The source is also saved on the new user, and `/admin` shows both.
- Do not save the source on the visitor's device (cookies, localStorage, sessionStorage) without asking for consent, and do not link a visit row to a user. The privacy page describes what we keep, so update it with any change.
- Many apps send no source. "Unknown" is normal, which is why the success screen asks how they heard about us (`users.heard_from`).

## Schedule sync

- `scripts/syncSchedules.ts` fetches collections per address, validates them with `lib/schedules/validateSchedule.ts`, and writes `upcoming_collections`, `sync_runs`, and the legacy user fields.
- Validation judges the **pattern** of dates, not only the first one. A single off-weekday date followed by usual-day dates is accepted with a notice. Every date off-pattern is an `anomaly`. A status other than `ok` on an active user's council fails the run and opens a GitHub issue.
- Cached dates that the council no longer lists are removed, within the window the provider just returned.
- Festive period (18 Dec to 16 Jan) and UK bank holidays (±7 days) widen the allowance for weekday changes.

- `holiday_overrides` apply to every council (`lib/schedules/applyHolidayOverrides.ts`). For scraped councils a date only moves while it is still on the address's usual weekday, because some councils already return the revised day. A scraped collection that lands on a bank holiday with no override raises an alert.
- `YEARLESS_MODULES` in the Python worker lists councils whose dates have no year. The library stamps the current one, so January dates need rolling forward in December.
- `FORTNIGHT_ROLLING_MODULES` is for South Oxfordshire. The library adds fortnights to dates that look past, which gives wrong dates around Christmas. The worker works out the year from the weekday, and drops festive dates the council did not state.

### How the sync is started

- **Primary:** Vercel Cron calls `/api/cron/trigger-sync` at 05:15 and 15:45 UTC. That route dispatches the `sync-schedules.yml` workflow using `GITHUB_TOKEN`.
- **Backup:** GitHub's own schedule runs at 06:17 and 16:43 UTC. A guard job skips it if a run succeeded or is running in the last 10 hours.
- **New sign-ups:** `lib/github/syncNewSignUp.ts` starts the same workflow with `only_new`, which syncs only active sign-ups from the last 24 hours with no dates. The repo is public, so never pass anything about the person as an input. These runs have their own title and `concurrency` group: the guard ignores them, and they cannot replace a waiting daily sync.
- A `concurrency` group stops two full syncs from overlapping.

Do not move the sync onto Vercel functions. It needs Python and Chrome (Selenium), and Vercel functions have neither.

## Secrets and configuration

- Secrets are never committed. `next-app/.env.example` lists variable names only. Keep it in sync when adding a variable.
- GitHub Actions secrets and Vercel environment variables are separate stores. A variable used by both must be set in both.
- `CRON_SECRET` protects every `/api/cron/*` route. Keep the bearer check and use the timing-safe comparison already in the route files.
- Do not paste secret values into issues, PRs, commit messages, or chat.

## Working conventions

- Branch: develop on the branch the task names. Merging to `main` deploys to Vercel production. Squash-merge via PR once build, tests and lint pass and the preview has been checked; otherwise ask the owner first.
- Commit messages use Conventional Commits (`feat:`, `fix:`, `docs:`), with a short subject and a body explaining why.
- Tests sit next to the code they cover (`*.test.ts`, `*.test.mjs`, `test_*.py`). New behaviour needs a test, and a bug fix needs a test that fails without the fix.
- Keep changes small and scoped. Do not reformat unrelated files.

## Working with the owner

Applies to any agent (Claude Code, Antigravity, others). The owner works from a phone.

- **Questions:** multiple choice, up to 4 per round, more rounds if needed. "Grill me" always means grill, even on a plain question: answer it first, then ask.
- **Make vs discuss:** "make / change X" means build it and ship it. If we're only discussing an idea, show mockups before building.
- **Vague feedback** ("I don't like this screen"): screenshot the current screen first, then ask with options.
- **Parallel sessions** may touch the same files: before merging, pull `main`, resolve conflicts and rerun the checks without asking.
- **New chat** for each unrelated feature or when context is large: save a handoff prompt in `docs/` and give it in one line.
- **Finished work** ends with: the live or preview link, one phone-sized screenshot of what changed (if visual), 1-3 bullets on what changed from the user's view, 1-2 follow-up ideas, and the rough session cost if the tool can tell.
- Short answers, no em dashes, no ASCII diagrams. Never spoil films, TV or sport. Setup steps for the owner: numbered, a direct link for every step, only the ones an agent can't do.

## Gotchas

- The Supabase direct host is IPv6-only. Use the IPv4 Session Pooler in `DATABASE_URL` for GitHub Actions and Vercel (see `docs/SPEC.md` section 2).
- Vercel's Hobby plan allows 100 deployments a day across every project on the account, and every push to a branch uses one. Once it is used up, nothing reaches production for up to 24 hours. Batch commits before pushing. `docs/*` and `dependabot/*` branches skip previews (`git.deploymentEnabled` in `next-app/vercel.json`): rely on CI for them, and use another branch name for anything that needs a preview.
- Vercel only applies changed environment variables to a new deployment. After changing one, redeploy.
- The Gemini triage model comes from the `GEMINI_MODEL` repo variable, falling back to the default in both `.github/workflows/ai-issue-triage.yml` and `.github/scripts/gemini-triage.mjs`. Update both. Google retires models, so check the model still exists when triage fails with a 404.
- `BostonBoroughCouncil` and `RochdaleCouncil` are blocked by WAF/bot checks and disabled in both the TypeScript provider and the Python worker (`BLOCKED_MODULES`). Both use deterministic recurrence rules and holiday overrides instead. Nothing checks those dates automatically, so the reminder cron posts a Discord alert to check them by hand on the 1st of each month and 3 days before each bank holiday (`lib/schedules/manualCheck.ts`).
- Retested on 27 Dec 2026: Boston answers a plain request with a Cloudflare challenge (403). The library's Boston scraper gets past it by imitating Chrome. Do not enable it: we do not disguise ourselves to get round a council's bot check. The fix is permission or a data feed.
- `/r/<token>` asks "Are these dates right?". "No" files a report and alerts Discord. "Yes" is saved in `feedback_reports` as `dates_confirmed`, already resolved.
