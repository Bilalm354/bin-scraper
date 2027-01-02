import fs from "node:fs";
import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, notExists, notInArray, sql } from "drizzle-orm";
import { closeDb, db } from "../db";
import {
  holidayOverridesTable,
  syncRunsTable,
  upcomingCollectionsTable,
  usersTable,
} from "../db/schema";
import { postToAlertsChannel } from "../functions/discord/postToAlertsChannel";
import { getCouncilCheckUrl } from "../lib/councils/councilCheckLink";
import {
  findCouncilByLegacyWebsite,
  findCouncilBySlug,
  type CouncilEntry,
} from "../lib/councils/resolveCouncil";
import {
  closeIssuesByDedupKeys,
  createOrUpdateIssue,
} from "../lib/github/createOrUpdateIssue";
import { buildAddressKey } from "../lib/normalize";
import { fetchForAddress } from "../lib/providers/fetchForAddress";
import {
  applyHolidayOverrides,
  findUnconfirmedHolidayDates,
} from "../lib/schedules/applyHolidayOverrides";
import {
  fetchUkBankHolidays,
  getUpcomingUnverifiedHolidays,
  type BankHolidayEvent,
} from "../lib/schedules/bankHolidays";
import {
  shouldAutoCloseCouncilIssue,
  type SyncRunStatusRow,
} from "../lib/schedules/recoveryCheck";
import {
  validateSchedule,
  type ScheduleValidationResult,
} from "../lib/schedules/validateSchedule";
import { writeRunSummary } from "../lib/github/writeRunSummary";

function getUkTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

interface AddressSyncGroup {
  addressKey: string;
  council: CouncilEntry;
  postcode: string;
  houseNumber: string;
  street: string | null;
  city: string | null;
  uprn: string | null;
  expectedWeekday: number | null;
  hasActiveUser: boolean;
  userIds: number[];
}

interface CouncilSyncResult {
  councilSlug: string;
  provider: string;
  active: boolean;
  status: string;
  upcomingDates: number;
  error: string | null;
}

/** Long enough to try again on later sign-ups if the first try failed. */
const NEW_SIGN_UP_MS = 24 * 60 * 60 * 1000;

/**
 * With `onlyNew`, syncs just the recent sign-ups that have no dates yet, and
 * skips the checks that need every address. The daily sync still does those.
 */
async function runSync(
  includeInactive: boolean,
  onlyNew: boolean
): Promise<number> {
  const todayStr = getUkTodayIso();
  const startedAt = Date.now();
  let failureCount = 0;

  console.log({
    msg: "Starting multi-council schedule sync",
    todayUk: todayStr,
    includeInactive,
    onlyNew,
    timestamp: new Date().toISOString(),
  });

  let bankHolidays: BankHolidayEvent[] = [];
  try {
    bankHolidays = await fetchUkBankHolidays();
  } catch (error) {
    console.warn({
      msg: "Unable to fetch GOV.UK bank holidays; continuing without holiday context",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const holidayOverrides = await db
    .select()
    .from(holidayOverridesTable)
    .where(isNotNull(holidayOverridesTable.verifiedAt));
  const unconfirmedHolidays: Array<{
    councilSlug: string;
    holiday: BankHolidayEvent;
  }> = [];

  const targetUsers = await db
    .select()
    .from(usersTable)
    .where(
      includeInactive
        ? isNull(usersTable.unsubscribedAt)
        : and(
            eq(usersTable.isActive, true),
            isNull(usersTable.unsubscribedAt),
            onlyNew
              ? and(
                  gte(
                    usersTable.createdAt,
                    new Date(startedAt - NEW_SIGN_UP_MS)
                  ),
                  notExists(
                    db
                      .select({ id: upcomingCollectionsTable.id })
                      .from(upcomingCollectionsTable)
                      .where(
                        and(
                          eq(
                            upcomingCollectionsTable.addressKey,
                            usersTable.addressKey
                          ),
                          gt(upcomingCollectionsTable.collectionDate, todayStr)
                        )
                      )
                  )
                )
              : undefined
          )
    );

  const groupsByAddress = new Map<string, AddressSyncGroup>();
  const unresolvedActiveUserIds: number[] = [];
  const unresolvedInactiveUserIds: number[] = [];

  for (const user of targetUsers) {
    const isActiveUser = Boolean(user.isActive);
    const council =
      (user.councilSlug ? findCouncilBySlug(user.councilSlug) : null) ??
      findCouncilByLegacyWebsite(user.councilWebsite);

    if (!council) {
      if (isActiveUser) {
        unresolvedActiveUserIds.push(user.id);
      } else {
        unresolvedInactiveUserIds.push(user.id);
      }
      continue;
    }

    const addressKey =
      user.addressKey ||
      buildAddressKey({
        councilSlug: council.councilSlug,
        uprn: user.uprn,
        postcode: user.postcode,
        houseNumber: user.houseNumber,
      });

    const existing = groupsByAddress.get(addressKey);
    if (existing) {
      existing.userIds.push(user.id);
      existing.hasActiveUser = existing.hasActiveUser || isActiveUser;
      if (existing.expectedWeekday === null && user.expectedWeekday !== null) {
        existing.expectedWeekday = user.expectedWeekday;
      }
    } else {
      groupsByAddress.set(addressKey, {
        addressKey,
        council,
        postcode: user.postcode,
        houseNumber: user.houseNumber,
        street: user.street,
        city: user.city,
        uprn: user.uprn,
        expectedWeekday: user.expectedWeekday,
        hasActiveUser: isActiveUser,
        userIds: [user.id],
      });
    }
  }

  if (unresolvedActiveUserIds.length > 0) {
    failureCount += unresolvedActiveUserIds.length;
    console.warn({
      msg: "Active users missing valid council configuration",
      count: unresolvedActiveUserIds.length,
      userIds: unresolvedActiveUserIds,
    });
  }

  if (unresolvedInactiveUserIds.length > 0) {
    console.warn({
      msg: "Inactive users missing valid council configuration (diagnostic)",
      count: unresolvedInactiveUserIds.length,
      userIds: unresolvedInactiveUserIds,
    });
  }

  const recurrenceCouncilsInUse = new Set<string>();
  const failedCouncils = new Map<string, string>();
  const activeAddressesByCouncil = new Map<string, Set<string>>();
  const createdIssueNumbers = new Set<number>();
  const councilResults: CouncilSyncResult[] = [];
  let syncedAddressCount = 0;
  const notices: Array<{ councilSlug: string; notice: string }> = [];

  for (const group of groupsByAddress.values()) {
    const addrStart = Date.now();
    const { council } = group;

    if (group.hasActiveUser) {
      let addrSet = activeAddressesByCouncil.get(council.councilSlug);
      if (!addrSet) {
        addrSet = new Set<string>();
        activeAddressesByCouncil.set(council.councilSlug, addrSet);
      }
      addrSet.add(group.addressKey);
    }

    if (group.hasActiveUser && council.providerMode === "recurrence") {
      recurrenceCouncilsInUse.add(council.councilSlug);
    }

    try {
      const fetched = await fetchForAddress({
        addressKey: group.addressKey,
        council,
        postcode: group.postcode,
        houseNumber: group.houseNumber,
        street: group.street,
        city: group.city,
        uprn: group.uprn,
        fromDate: todayStr,
      });

      // Recurrence schedules already include these changes.
      const councilOverrides =
        council.providerMode === "recurrence"
          ? []
          : holidayOverrides.filter((o) => o.councilSlug === council.councilSlug);
      const { collections, movedFrom } = applyHolidayOverrides({
        collections: fetched,
        overrides: councilOverrides,
        expectedWeekday: group.expectedWeekday,
        bankHolidays,
        todayStr,
      });

      if (group.hasActiveUser && council.providerMode !== "recurrence") {
        for (const holiday of findUnconfirmedHolidayDates({
          collections,
          overrides: councilOverrides,
          bankHolidays,
        })) {
          unconfirmedHolidays.push({ councilSlug: council.councilSlug, holiday });
        }
      }

      // The old date may sit after every fresh date, where the cleanup below
      // does not look, and a reminder would still go out for it.
      if (movedFrom.length > 0) {
        await db
          .delete(upcomingCollectionsTable)
          .where(
            and(
              eq(upcomingCollectionsTable.addressKey, group.addressKey),
              gt(upcomingCollectionsTable.collectionDate, todayStr),
              inArray(upcomingCollectionsTable.collectionDate, movedFrom)
            )
          );
      }

      // The council still lists only a collection that already happened early.
      const onlyMovedToPast = fetched.length > 0 && collections.length === 0;

      const validation: ScheduleValidationResult = onlyMovedToPast
        ? { status: "ok", validCollections: [] }
        : validateSchedule({
            collections,
            todayStr,
            expectedWeekday: group.expectedWeekday,
            bankHolidays,
          });

      const durationMs = Date.now() - addrStart;

      await db.insert(syncRunsTable).values({
        addressKey: group.addressKey,
        councilSlug: council.councilSlug,
        provider: council.providerMode,
        status: validation.status,
        error: validation.reason ?? null,
        durationMs,
      });

      if (validation.status !== "ok") {
        councilResults.push({
          councilSlug: council.councilSlug,
          provider: council.providerMode,
          active: group.hasActiveUser,
          status: validation.status,
          upcomingDates: 0,
          error: validation.reason ?? null,
        });

        if (group.hasActiveUser) {
          failureCount += 1;
          failedCouncils.set(
            council.councilSlug,
            validation.reason || `Validation status: ${validation.status}`
          );

          console.error({
            msg: "Schedule validation flagged anomaly or invalid output",
            councilSlug: council.councilSlug,
            status: validation.status,
            reason: validation.reason,
            affectedUsers: group.userIds.length,
          });

          const issueRes = await createOrUpdateIssue({
            title: `[${validation.status}] Schedule check failed for ${council.name} (${council.councilSlug})`,
            body: [
              `Automated schedule validation reported **${validation.status}** for council \`${council.councilSlug}\` (provider: \`${council.providerMode}\`).`,
              "",
              `- **Reason:** ${validation.reason ?? "Unknown"}`,
              `- **Affected active users:** ${group.userIds.length}`,
              `- **Checked on (UK date):** ${todayStr}`,
              ...(validation.offPatternDates?.length
                ? [`- **Off-pattern dates:** ${validation.offPatternDates.join(", ")}`]
                : []),
              "",
              "_Note: All PII has been omitted. Previous cached schedule was preserved rather than overwriting with suspicious data._",
            ].join("\n"),
            labels: ["scraper-bug"],
            dedupKey: `sync:${council.councilSlug}`,
          }).catch(() => null);
          if (issueRes?.action === "created" && issueRes.issueNumber) {
            createdIssueNumbers.add(issueRes.issueNumber);
          }
        } else {
          console.warn({
            msg: "Diagnostic sync validation non-ok for inactive-only address",
            councilSlug: council.councilSlug,
            status: validation.status,
            reason: validation.reason,
            affectedUsers: group.userIds.length,
          });
        }

        continue;
      }

      // Persist valid upcoming collections
      for (const col of validation.validCollections) {
        await db
          .insert(upcomingCollectionsTable)
          .values({
            addressKey: group.addressKey,
            councilSlug: council.councilSlug,
            collectionDate: col.collectionDate,
            binTypes: col.binTypes,
            source: col.source,
            fetchedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [
              upcomingCollectionsTable.addressKey,
              upcomingCollectionsTable.collectionDate,
            ],
            set: {
              binTypes: col.binTypes,
              source: col.source,
              fetchedAt: new Date(),
            },
          });
      }

      // Remove cached dates the council no longer lists (e.g. a collection moved
      // from Friday to Saturday), so reminders are not sent for the old date.
      // Only within the window the provider just returned, so dates beyond its
      // horizon are kept.
      const freshDates = validation.validCollections.map((c) => c.collectionDate);
      const lastFreshDate = freshDates[freshDates.length - 1];
      if (lastFreshDate) {
        const removed = await db
          .delete(upcomingCollectionsTable)
          .where(
            and(
              eq(upcomingCollectionsTable.addressKey, group.addressKey),
              gt(upcomingCollectionsTable.collectionDate, todayStr),
              lte(upcomingCollectionsTable.collectionDate, lastFreshDate),
              notInArray(upcomingCollectionsTable.collectionDate, freshDates)
            )
          )
          .returning({ collectionDate: upcomingCollectionsTable.collectionDate });
        if (removed.length > 0) {
          console.warn({
            msg: "Removed cached collection dates the council no longer lists",
            councilSlug: council.councilSlug,
            removedDates: removed.map((r) => r.collectionDate),
          });
        }
      }

      if (validation.notice) {
        notices.push({ councilSlug: council.councilSlug, notice: validation.notice });
        console.warn({
          msg: "Schedule accepted with a one-off weekday change",
          councilSlug: council.councilSlug,
          notice: validation.notice,
        });
      }

      // Keep legacy fields & expectedWeekday synchronized cleanly (never mutate isActive)
      const nextCollection = validation.validCollections[0];
      if (nextCollection) {
        const legacyTimestamp = new Date(`${nextCollection.collectionDate}T08:00:00Z`);
        const legacyPreview = `${nextCollection.collectionDate}: ${nextCollection.binTypes.join(", ")}`;
        for (const userId of group.userIds) {
          await db
            .update(usersTable)
            .set({
              addressKey: group.addressKey,
              councilSlug: council.councilSlug,
              expectedWeekday:
                group.expectedWeekday ?? validation.nextWeekday ?? null,
              binIsNextDueOnTimestamp: legacyTimestamp,
              nextMessageToSend: legacyPreview,
              updatedAt: new Date(),
            })
            .where(eq(usersTable.id, userId));
        }
      }

      syncedAddressCount += 1;
      councilResults.push({
        councilSlug: council.councilSlug,
        provider: council.providerMode,
        active: group.hasActiveUser,
        status: "ok",
        upcomingDates: validation.validCollections.length,
        error: null,
      });

      console.log({
        msg: "Synced address schedule",
        councilSlug: council.councilSlug,
        provider: council.providerMode,
        active: group.hasActiveUser,
        upcomingDates: validation.validCollections.length,
        durationMs,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const durationMs = Date.now() - addrStart;

      await db
        .insert(syncRunsTable)
        .values({
          addressKey: group.addressKey,
          councilSlug: council.councilSlug,
          provider: council.providerMode,
          status: "failed",
          error: errMsg.slice(0, 500),
          durationMs,
        })
        .catch(() => {});

      councilResults.push({
        councilSlug: council.councilSlug,
        provider: council.providerMode,
        active: group.hasActiveUser,
        status: "failed",
        upcomingDates: 0,
        error: errMsg.slice(0, 300),
      });

      if (group.hasActiveUser) {
        failureCount += 1;
        failedCouncils.set(council.councilSlug, errMsg);

        console.error({
          msg: "Failed syncing address schedule",
          councilSlug: council.councilSlug,
          provider: council.providerMode,
          error: errMsg,
          affectedUsers: group.userIds.length,
        });

        const issueRes = await createOrUpdateIssue({
          title: `Sync failure for ${council.name} (${council.councilSlug})`,
          body: [
            `Scheduled sync failed for council \`${council.councilSlug}\` using provider \`${council.providerMode}\`.`,
            "",
            `- **Error:** \`${errMsg.slice(0, 400)}\``,
            `- **Affected active users:** ${group.userIds.length}`,
            `- **Date (UK):** ${todayStr}`,
          ].join("\n"),
          labels: ["scraper-bug"],
          dedupKey: `sync:${council.councilSlug}`,
        }).catch(() => null);
        if (issueRes?.action === "created" && issueRes.issueNumber) {
          createdIssueNumbers.add(issueRes.issueNumber);
        }
      } else {
        console.warn({
          msg: "Diagnostic sync failed for inactive-only address",
          councilSlug: council.councilSlug,
          provider: council.providerMode,
          error: errMsg,
          affectedUsers: group.userIds.length,
        });
      }
    }
  }

  // Bank Holiday Watchdog: recurrence councils (e.g. Boston) for every upcoming
  // holiday, scraped councils only when a collection lands on the holiday itself.
  if (!onlyNew && bankHolidays.length > 0) {
    const recurrenceAlerts = getUpcomingUnverifiedHolidays({
      holidays: bankHolidays,
      existingOverrides: holidayOverrides,
      councilSlugs: Array.from(recurrenceCouncilsInUse),
      todayStr,
      lookaheadDays: 14,
    });
    const unverified = Array.from(
      new Map(
        [...recurrenceAlerts, ...unconfirmedHolidays].map((a) => [
          `${a.councilSlug}:${a.holiday.date}`,
          a,
        ])
      ).values()
    );

    for (const alert of unverified) {
      console.warn({
        msg: "Upcoming UK bank holiday needs override confirmation",
        councilSlug: alert.councilSlug,
        holidayDate: alert.holiday.date,
        holidayTitle: alert.holiday.title,
      });

      const issueRes = await createOrUpdateIssue({
        title: `Confirm bank holiday schedule: ${alert.councilSlug} (${alert.holiday.title} - ${alert.holiday.date})`,
        body: [
          `Upcoming UK bank holiday **${alert.holiday.title}** on \`${alert.holiday.date}\` needs checking for \`${alert.councilSlug}\`.`,
          "",
          recurrenceCouncilsInUse.has(alert.councilSlug)
            ? "It uses recurrence rules and has no verified entry in `holiday_overrides` around this date."
            : "The council's own feed lists a collection on the bank holiday itself, which most councils move. Reminders will go out for that date unless it is changed.",
          "",
          "Action: Check the council's bank holiday collection notice and add an override (or confirm no change) in `/admin`.",
        ].join("\n"),
        labels: ["bank-holiday-alert"],
        dedupKey: `holiday:${alert.councilSlug}:${alert.holiday.date}`,
      }).catch(() => null);
      if (issueRes?.action === "created" && issueRes.issueNumber) {
        createdIssueNumbers.add(issueRes.issueNumber);
      }

      await postToAlertsChannel({
        title: "Upcoming Bank Holiday Check Needed",
        summary: `Confirm ${alert.councilSlug} bin schedule for ${alert.holiday.title} (${alert.holiday.date}).`,
        url: getCouncilCheckUrl(alert.councilSlug) ?? undefined,
        fields: [
          { name: "Council", value: alert.councilSlug, inline: true },
          { name: "Holiday", value: alert.holiday.date, inline: true },
        ],
      }).catch(() => {});
    }
  }

  // Staleness check: alert if any active address has not synced ok in > 7 days
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000);
  const recentOkRows = await db
    .select({ addressKey: syncRunsTable.addressKey })
    .from(syncRunsTable)
    .where(
      and(
        eq(syncRunsTable.status, "ok"),
        gte(syncRunsTable.createdAt, sevenDaysAgo)
      )
    )
    .orderBy(desc(syncRunsTable.createdAt));

  const recentOkSet = new Set(recentOkRows.map((r) => r.addressKey));
  const staleCouncils = new Set<string>();
  for (const group of groupsByAddress.values()) {
    if (!onlyNew && group.hasActiveUser && !recentOkSet.has(group.addressKey)) {
      staleCouncils.add(group.council.councilSlug);
    }
  }

  if (staleCouncils.size > 0) {
    await postToAlertsChannel({
      title: "Stale Council Schedules Detected (>7 days)",
      summary: `Councils without a successful sync in 7 days: ${Array.from(staleCouncils).join(", ")}`,
    }).catch(() => {});
  }

  if (failedCouncils.size > 0 || unresolvedActiveUserIds.length > 0) {
    await postToAlertsChannel({
      title: "Schedule Sync Summary (With Failures)",
      summary: `Synced ${syncedAddressCount}/${groupsByAddress.size} addresses in ${Date.now() - startedAt}ms.`,
      fields: [
        {
          name: "Failed Councils",
          value:
            Array.from(failedCouncils.keys()).join(", ") || "none",
          inline: true,
        },
        {
          name: "Unresolved Users",
          value: String(unresolvedActiveUserIds.length),
          inline: true,
        },
      ],
    }).catch(() => {});
  }

  const autoCloseEntries: Array<{ dedupKey: string; commentBody: string }> = [];
  for (const [councilSlug, addrSet] of activeAddressesByCouncil.entries()) {
    if (onlyNew || failedCouncils.has(councilSlug)) continue;
    const addrKeys = Array.from(addrSet);
    const recentRuns: SyncRunStatusRow[] = [];
    for (const addressKey of addrKeys) {
      const rows = await db
        .select({
          addressKey: syncRunsTable.addressKey,
          status: syncRunsTable.status,
        })
        .from(syncRunsTable)
        .where(eq(syncRunsTable.addressKey, addressKey))
        .orderBy(desc(syncRunsTable.createdAt), desc(syncRunsTable.id))
        .limit(2);
      recentRuns.push(...rows);
    }
    if (shouldAutoCloseCouncilIssue(addrKeys, recentRuns, 2)) {
      autoCloseEntries.push({
        dedupKey: `sync:${councilSlug}`,
        commentBody: `Auto-closing: \`${councilSlug}\` passed 2 consecutive scheduled syncs (latest UK date: ${todayStr}).`,
      });
    }
  }

  if (autoCloseEntries.length > 0) {
    const closeResults = await closeIssuesByDedupKeys(autoCloseEntries).catch(
      () => []
    );
    for (const res of closeResults) {
      if (res.action === "closed") {
        console.log({
          msg: "Auto-closed recovered council issue",
          dedupKey: res.dedupKey,
          issueNumber: res.issueNumber,
        });
      }
    }
  }

  const createdIssuesFile = process.env.CREATED_ISSUES_FILE;
  if (createdIssuesFile && createdIssueNumbers.size > 0) {
    fs.writeFileSync(
      createdIssuesFile,
      `${Array.from(createdIssueNumbers).join("\n")}\n`,
      "utf8"
    );
  }

  console.log({
    msg: "Schedule sync finished",
    includeInactive,
    totalAddresses: groupsByAddress.size,
    syncedAddressCount,
    failureCount,
    unresolvedInactiveUsers: unresolvedInactiveUserIds.length,
    councilResults,
    durationMs: Date.now() - startedAt,
  });

  await writeRunSummary({
    todayStr,
    includeInactive,
    totalAddresses: groupsByAddress.size,
    syncedAddressCount,
    failureCount,
    unresolvedActiveUsers: unresolvedActiveUserIds.length,
    councilResults,
    notices,
    staleCouncils: Array.from(staleCouncils),
  }).catch(() => {});

  // Ensure sql import referenced for drizzle health if needed
  void sql;
  return failureCount;
}

async function main() {
  const includeInactive = process.argv.includes("--include-inactive");
  try {
    const failures = await runSync(
      includeInactive,
      process.argv.includes("--only-new")
    );
    if (failures > 0) {
      process.exitCode = 1;
    }
  } catch (error) {
    process.exitCode = 1;
    console.error({
      msg: "Fatal error in syncSchedules",
      error: error instanceof Error ? error.message : String(error),
    });
    await postToAlertsChannel({
      title: "Schedule Sync Fatal Error",
      summary: error instanceof Error ? error.message : String(error),
    }).catch(() => {});
  } finally {
    await closeDb();
  }
}

main();
