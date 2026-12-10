import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { closeDb, db } from "../db";
import {
  holidayOverridesTable,
  syncRunsTable,
  upcomingCollectionsTable,
  usersTable,
} from "../db/schema";
import { postToAlertsChannel } from "../functions/discord/postToAlertsChannel";
import {
  findCouncilByLegacyWebsite,
  findCouncilBySlug,
  type CouncilEntry,
} from "../lib/councils/resolveCouncil";
import { createOrUpdateIssue } from "../lib/github/createOrUpdateIssue";
import { buildAddressKey } from "../lib/normalize";
import { fetchForAddress } from "../lib/providers/fetchForAddress";
import {
  fetchUkBankHolidays,
  getUpcomingUnverifiedHolidays,
  type BankHolidayEvent,
} from "../lib/schedules/bankHolidays";
import { validateSchedule } from "../lib/schedules/validateSchedule";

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
  userIds: number[];
}

async function runSync(): Promise<number> {
  const todayStr = getUkTodayIso();
  const startedAt = Date.now();
  let failureCount = 0;

  console.log({
    msg: "Starting multi-council schedule sync",
    todayUk: todayStr,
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

  const activeUsers = await db
    .select()
    .from(usersTable)
    .where(
      and(eq(usersTable.isActive, true), isNull(usersTable.unsubscribedAt))
    );

  const groupsByAddress = new Map<string, AddressSyncGroup>();
  const unresolvedUserIds: number[] = [];

  for (const user of activeUsers) {
    const council =
      (user.councilSlug ? findCouncilBySlug(user.councilSlug) : null) ??
      findCouncilByLegacyWebsite(user.councilWebsite);

    if (!council) {
      unresolvedUserIds.push(user.id);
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
        userIds: [user.id],
      });
    }
  }

  if (unresolvedUserIds.length > 0) {
    failureCount += unresolvedUserIds.length;
    console.warn({
      msg: "Active users missing valid council configuration",
      count: unresolvedUserIds.length,
      userIds: unresolvedUserIds,
    });
  }

  const recurrenceCouncilsInUse = new Set<string>();
  const failedCouncils = new Map<string, string>();
  let syncedAddressCount = 0;

  for (const group of groupsByAddress.values()) {
    const addrStart = Date.now();
    const { council } = group;

    if (council.providerMode === "recurrence") {
      recurrenceCouncilsInUse.add(council.councilSlug);
    }

    try {
      const collections = await fetchForAddress({
        addressKey: group.addressKey,
        council,
        postcode: group.postcode,
        houseNumber: group.houseNumber,
        street: group.street,
        city: group.city,
        uprn: group.uprn,
        fromDate: todayStr,
      });

      const validation = validateSchedule({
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

        await createOrUpdateIssue({
          title: `[${validation.status}] Schedule check failed for ${council.name} (${council.councilSlug})`,
          body: [
            `Automated schedule validation reported **${validation.status}** for council \`${council.councilSlug}\` (provider: \`${council.providerMode}\`).`,
            "",
            `- **Reason:** ${validation.reason ?? "Unknown"}`,
            `- **Affected active users:** ${group.userIds.length}`,
            `- **Checked on (UK date):** ${todayStr}`,
            "",
            "_Note: All PII has been omitted. Previous cached schedule was preserved rather than overwriting with suspicious data._",
          ].join("\n"),
          labels: ["scraper-bug"],
          dedupKey: `sync:${council.councilSlug}`,
        }).catch(() => {});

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

      // Keep legacy fields & expectedWeekday synchronized cleanly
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
      console.log({
        msg: "Synced address schedule",
        councilSlug: council.councilSlug,
        provider: council.providerMode,
        upcomingDates: validation.validCollections.length,
        durationMs,
      });
    } catch (error) {
      failureCount += 1;
      const errMsg = error instanceof Error ? error.message : String(error);
      const durationMs = Date.now() - addrStart;
      failedCouncils.set(council.councilSlug, errMsg);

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

      console.error({
        msg: "Failed syncing address schedule",
        councilSlug: council.councilSlug,
        provider: council.providerMode,
        error: errMsg,
        affectedUsers: group.userIds.length,
      });

      await createOrUpdateIssue({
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
      }).catch(() => {});
    }
  }

  // Bank Holiday Watchdog for recurrence councils (e.g. Boston)
  if (recurrenceCouncilsInUse.size > 0 && bankHolidays.length > 0) {
    const existingOverrides = await db.select().from(holidayOverridesTable);
    const unverified = getUpcomingUnverifiedHolidays({
      holidays: bankHolidays,
      existingOverrides,
      councilSlugs: Array.from(recurrenceCouncilsInUse),
      todayStr,
      lookaheadDays: 14,
    });

    for (const alert of unverified) {
      console.warn({
        msg: "Upcoming UK bank holiday needs override confirmation",
        councilSlug: alert.councilSlug,
        holidayDate: alert.holiday.date,
        holidayTitle: alert.holiday.title,
      });

      await createOrUpdateIssue({
        title: `Confirm bank holiday schedule: ${alert.councilSlug} (${alert.holiday.title} - ${alert.holiday.date})`,
        body: [
          `Upcoming UK bank holiday **${alert.holiday.title}** on \`${alert.holiday.date}\` is within 14 days.`,
          "",
          `Council \`${alert.councilSlug}\` uses deterministic recurrence rules and has no verified entry in \`holiday_overrides\` around this date.`,
          "",
          "Action: Check the council's bank holiday collection notice and add an override (or confirm no change) in `/admin`.",
        ].join("\n"),
        labels: ["bank-holiday-alert"],
        dedupKey: `holiday:${alert.councilSlug}:${alert.holiday.date}`,
      }).catch(() => {});

      await postToAlertsChannel({
        title: "Upcoming Bank Holiday Check Needed",
        summary: `Confirm ${alert.councilSlug} bin schedule for ${alert.holiday.title} (${alert.holiday.date}).`,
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
    if (!recentOkSet.has(group.addressKey)) {
      staleCouncils.add(group.council.councilSlug);
    }
  }

  if (staleCouncils.size > 0) {
    await postToAlertsChannel({
      title: "Stale Council Schedules Detected (>7 days)",
      summary: `Councils without a successful sync in 7 days: ${Array.from(staleCouncils).join(", ")}`,
    }).catch(() => {});
  }

  if (failedCouncils.size > 0 || unresolvedUserIds.length > 0) {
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
          value: String(unresolvedUserIds.length),
          inline: true,
        },
      ],
    }).catch(() => {});
  }

  console.log({
    msg: "Schedule sync finished",
    totalAddresses: groupsByAddress.size,
    syncedAddressCount,
    failureCount,
    durationMs: Date.now() - startedAt,
  });

  // Ensure sql import referenced for drizzle health if needed
  void sql;
  return failureCount;
}

async function main() {
  try {
    const failures = await runSync();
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
