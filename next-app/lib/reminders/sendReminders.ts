import crypto from "node:crypto";
import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { db } from "../../db";
import {
  holidayOverridesTable,
  notificationLogsTable,
  upcomingCollectionsTable,
  usersTable,
} from "../../db/schema";
import { postToAlertsChannel } from "../../functions/discord/postToAlertsChannel";
import { sendSms, type SendSmsResult } from "../../functions/sendSms";
import { isOutOfCredits } from "../../functions/smsBalance";
import { getCouncilCheckUrl } from "../councils/councilCheckLink";
import {
  findCouncilByLegacyWebsite,
  findCouncilBySlug,
} from "../councils/resolveCouncil";
import { getUkDateString, getUkTomorrowDateString } from "../date/ukDate";
import { getAppEnv, getSmsEnv, type SmsMode } from "../env";
import { buildAddressKey } from "../normalize";
import {
  fetchUkBankHolidays,
  type BankHolidayEvent,
} from "../schedules/bankHolidays";
import { getManualCheckReason } from "../schedules/manualCheck";
import { isDateUnsure, type CouncilOverride } from "../schedules/unsureDates";
import { formatReminderSms } from "./formatReminderSms";
import {
  patternWindow,
  planForTomorrow,
  type DatedCollection,
} from "./movedCollections";

/** Each text takes about a second, so send a few at once. */
const SENDS_AT_ONCE = 3;

export interface ReminderCandidateUser {
  id: number;
  phone: string;
  addressKey: string | null;
  councilSlug: string | null;
  councilWebsite: string | null;
  uprn: string | null;
  postcode: string;
  houseNumber: string;
  expectedWeekday: number | null;
}

export interface NotificationLogInsert {
  userId: number;
  collectionDate: string;
  reportToken: string;
  message: string;
  mode: SmsMode;
  status: string;
  segments: number;
  binCount?: number | null;
  providerMessageId?: string | null;
  error?: string | null;
}

export interface NotificationLogFinalize {
  status: string;
  segments: number;
  providerMessageId?: string | null;
  error?: string | null;
}

export interface SendRemindersStore {
  getActiveUsers(): Promise<ReminderCandidateUser[]>;
  getCollectionsBetween(
    from: string,
    to: string
  ): Promise<Array<DatedCollection & { addressKey: string }>>;
  /** All councils' holiday overrides, confirmed or not. */
  getHolidayOverrides(): Promise<CouncilOverride[]>;
  getAlreadySentLiveUserIds(collectionDate: string): Promise<Set<number>>;
  /** Live texts from a run that stopped before saving the result. */
  countUnfinishedLiveTexts(collectionDate: string): Promise<number>;
  reserveNotificationLog(row: NotificationLogInsert): Promise<{ id: number }>;
  finalizeNotificationLog(
    id: number,
    update: NotificationLogFinalize
  ): Promise<void>;
}

const defaultStore: SendRemindersStore = {
  async getActiveUsers() {
    return db
      .select({
        id: usersTable.id,
        phone: usersTable.phone,
        addressKey: usersTable.addressKey,
        councilSlug: usersTable.councilSlug,
        councilWebsite: usersTable.councilWebsite,
        uprn: usersTable.uprn,
        postcode: usersTable.postcode,
        houseNumber: usersTable.houseNumber,
        expectedWeekday: usersTable.expectedWeekday,
      })
      .from(usersTable)
      .where(
        and(eq(usersTable.isActive, true), isNull(usersTable.unsubscribedAt))
      );
  },

  async getCollectionsBetween(from: string, to: string) {
    return db
      .select({
        addressKey: upcomingCollectionsTable.addressKey,
        collectionDate: upcomingCollectionsTable.collectionDate,
        binTypes: upcomingCollectionsTable.binTypes,
      })
      .from(upcomingCollectionsTable)
      .where(
        and(
          gte(upcomingCollectionsTable.collectionDate, from),
          lte(upcomingCollectionsTable.collectionDate, to)
        )
      );
  },

  async getHolidayOverrides() {
    return db
      .select({
        councilSlug: holidayOverridesTable.councilSlug,
        originalDate: holidayOverridesTable.originalDate,
        revisedDate: holidayOverridesTable.revisedDate,
        binType: holidayOverridesTable.binType,
        verifiedAt: holidayOverridesTable.verifiedAt,
      })
      .from(holidayOverridesTable);
  },

  async getAlreadySentLiveUserIds(collectionDate: string) {
    const rows = await db
      .select({ userId: notificationLogsTable.userId })
      .from(notificationLogsTable)
      .where(
        and(
          eq(notificationLogsTable.collectionDate, collectionDate),
          inArray(notificationLogsTable.status, ["sending", "sent"]),
          eq(notificationLogsTable.mode, "live")
        )
      );
    return new Set(rows.map((r) => r.userId));
  },

  async countUnfinishedLiveTexts(collectionDate: string) {
    return db.$count(
      notificationLogsTable,
      and(
        eq(notificationLogsTable.collectionDate, collectionDate),
        eq(notificationLogsTable.status, "sending"),
        eq(notificationLogsTable.mode, "live")
      )
    );
  },

  async reserveNotificationLog(row: NotificationLogInsert) {
    const [inserted] = await db
      .insert(notificationLogsTable)
      .values({
        userId: row.userId,
        collectionDate: row.collectionDate,
        reportToken: row.reportToken,
        message: row.message,
        mode: row.mode,
        status: row.status,
        segments: row.segments,
        binCount: row.binCount ?? null,
        providerMessageId: row.providerMessageId ?? null,
        error: row.error ?? null,
      })
      .returning({ id: notificationLogsTable.id });
    return inserted;
  },

  async finalizeNotificationLog(
    id: number,
    update: NotificationLogFinalize
  ) {
    await db
      .update(notificationLogsTable)
      .set({
        status: update.status,
        segments: update.segments,
        providerMessageId: update.providerMessageId ?? null,
        error: update.error ?? null,
        sentAt: new Date(),
      })
      .where(eq(notificationLogsTable.id, id));
  },
};

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const errObj = error as { code?: unknown; cause?: { code?: unknown } };
  return errObj.code === "23505" || errObj.cause?.code === "23505";
}

export interface SendRemindersSummary {
  date: string;
  mode: SmsMode;
  targeted: number;
  sent: number;
  dryRun: number;
  blocked: number;
  failed: number;
  skippedAlreadySent: number;
  /** Of `targeted`, texts that only say tomorrow's collection has moved. */
  movedNotices: number;
  /** Of `targeted`, texts that say a bank holiday may change the date. */
  unsureNotices: number;
}

export interface SendRemindersDeps {
  /** The later run that only reaches people the first run missed. */
  isRetry?: boolean;
  now?: Date;
  store?: SendRemindersStore;
  sendSmsFn?: (opts: {
    to: string;
    message: string;
    userId?: number;
    collectionDate?: string;
  }) => Promise<SendSmsResult>;
  alertFn?: typeof postToAlertsChannel;
  fetchBankHolidaysFn?: () => Promise<BankHolidayEvent[]>;
  generateToken?: () => string;
}

export async function sendReminders(
  deps: SendRemindersDeps = {}
): Promise<SendRemindersSummary> {
  const now = deps.now ?? new Date();
  const isRetry = deps.isRetry ?? false;
  const store = deps.store ?? defaultStore;
  const sendSmsFn = deps.sendSmsFn ?? sendSms;
  const alertFn = deps.alertFn ?? postToAlertsChannel;
  const generateToken =
    deps.generateToken ?? (() => crypto.randomBytes(8).toString("base64url"));

  const { SMS_MODE } = getSmsEnv();
  const { NEXT_PUBLIC_APP_URL } = getAppEnv();
  const targetDate = getUkTomorrowDateString(now);
  const window = patternWindow(targetDate);

  const [activeUsers, collections, alreadySentIds, overrides, bankHolidays] =
    await Promise.all([
      store.getActiveUsers(),
      store.getCollectionsBetween(window.from, window.to),
      store.getAlreadySentLiveUserIds(targetDate),
      store.getHolidayOverrides(),
      // Reminders must still go out when GOV.UK is down.
      (deps.fetchBankHolidaysFn ?? fetchUkBankHolidays)().catch((error) => {
        console.warn({
          msg: "Unable to fetch bank holidays; sending reminders without them",
          error: error instanceof Error ? error.message : String(error),
        });
        return [] as BankHolidayEvent[];
      }),
    ]);

  const collectionsByAddress = new Map<string, DatedCollection[]>();
  for (const col of collections) {
    const list = collectionsByAddress.get(col.addressKey);
    if (list) list.push(col);
    else collectionsByAddress.set(col.addressKey, [col]);
  }

  const summary: SendRemindersSummary = {
    date: targetDate,
    mode: SMS_MODE,
    targeted: 0,
    sent: 0,
    dryRun: 0,
    blocked: 0,
    failed: 0,
    skippedAlreadySent: 0,
    movedNotices: 0,
    unsureNotices: 0,
  };

  /** Councils that block automated checks, so their dates are typed in. */
  const manualCouncils = new Set<string>();

  let outOfCredits = false;

  const remindUser = async (user: ReminderCandidateUser): Promise<void> => {
    const resolvedSlug =
      user.councilSlug ??
      findCouncilByLegacyWebsite(user.councilWebsite)?.councilSlug ??
      "pending";

    const addrKey =
      user.addressKey ||
      buildAddressKey({
        councilSlug: resolvedSlug,
        uprn: user.uprn,
        postcode: user.postcode,
        houseNumber: user.houseNumber,
      });

    const readFromCouncil =
      findCouncilBySlug(resolvedSlug)?.providerMode !== "recurrence";
    if (!readFromCouncil) {
      manualCouncils.add(resolvedSlug);
    }

    const plan = planForTomorrow({
      collections: collectionsByAddress.get(addrKey) ?? [],
      tomorrow: targetDate,
      expectedWeekday: user.expectedWeekday,
    });
    if (!plan) {
      return;
    }

    summary.targeted += 1;
    if (plan.binTypes.length === 0) {
      summary.movedNotices += 1;
    }
    const isUnsure = plan.binTypes.length > 0 && isDateUnsure({
      date: targetDate,
      binTypes: plan.binTypes,
      readFromCouncil,
      overrides: overrides.filter((o) => o.councilSlug === resolvedSlug),
      bankHolidays,
    });
    if (isUnsure) {
      summary.unsureNotices += 1;
    }

    if (alreadySentIds.has(user.id)) {
      summary.skippedAlreadySent += 1;
      return;
    }

    const reportToken = generateToken();
    const { message, segments } = formatReminderSms({
      ...plan,
      isUnsure,
      dateStr: targetDate,
      councilSlug: resolvedSlug,
      reportToken,
      appBaseUrl: NEXT_PUBLIC_APP_URL,
    });

    let reserved: { id: number };
    try {
      reserved = await store.reserveNotificationLog({
        userId: user.id,
        // Always tomorrow, even when the text is about a later date. Logging the
        // real date would make its own reminder look already sent.
        collectionDate: targetDate,
        reportToken,
        message,
        mode: SMS_MODE,
        status: "sending",
        segments,
        binCount: plan.binTypes.length,
      });
    } catch (reserveErr) {
      if (isUniqueViolation(reserveErr)) {
        summary.skippedAlreadySent += 1;
        return;
      }
      summary.failed += 1;
      const errMsg =
        reserveErr instanceof Error ? reserveErr.message : String(reserveErr);
      console.error({
        msg: "Failed reserving bin reminder log",
        userId: user.id,
        collectionDate: targetDate,
        error: errMsg,
      });
      return;
    }

    let smsResult: SendSmsResult;
    try {
      smsResult = await sendSmsFn({
        to: user.phone,
        message,
        userId: user.id,
        collectionDate: targetDate,
      });
    } catch (error) {
      summary.failed += 1;
      outOfCredits ||= isOutOfCredits(error);
      const errMsg = error instanceof Error ? error.message : String(error);
      console.error({
        msg: "Failed sending bin reminder",
        userId: user.id,
        collectionDate: targetDate,
        error: errMsg,
      });
      await store
        .finalizeNotificationLog(reserved.id, {
          status: "failed",
          segments,
          error: errMsg.slice(0, 500),
        })
        .catch(() => {});
      return;
    }

    try {
      await store.finalizeNotificationLog(reserved.id, {
        status: smsResult.status,
        segments: smsResult.segments,
        providerMessageId: smsResult.providerMessageId ?? null,
        error: smsResult.status === "blocked" ? smsResult.reason ?? null : null,
      });
    } catch (finalizeErr) {
      console.error({
        msg: "SMS processed but failed finalizing notification log",
        userId: user.id,
        collectionDate: targetDate,
        status: smsResult.status,
        error:
          finalizeErr instanceof Error
            ? finalizeErr.message
            : String(finalizeErr),
      });
    }

    if (smsResult.status === "sent") {
      summary.sent += 1;
    } else if (smsResult.status === "dry-run") {
      summary.dryRun += 1;
    } else if (smsResult.status === "blocked") {
      summary.blocked += 1;
    }
  };

  const queue = [...activeUsers];
  await Promise.all(
    Array.from({ length: SENDS_AT_ONCE }, async () => {
      for (let user = queue.shift(); user; user = queue.shift()) {
        await remindUser(user);
      }
    })
  );

  if (summary.failed > 0) {
    await alertFn({
      title: outOfCredits
        ? "Out of SMS credits: reminders failed"
        : "Nightly Reminder Failures",
      summary:
        `${summary.failed} reminder(s) failed for collection date ${targetDate}. ` +
        (outOfCredits ? "Top up VoodooSMS. Sign-up codes fail too. " : "") +
        (isRetry
          ? "This was the last try tonight."
          : "We will try again in about an hour."),
      fields: [
        { name: "Targeted", value: String(summary.targeted), inline: true },
        { name: "Sent", value: String(summary.sent), inline: true },
        { name: "Failed", value: String(summary.failed), inline: true },
      ],
    }).catch(() => {});
  }

  if (isRetry) {
    // We cannot tell whether these reached anyone, so never send them twice.
    const unfinished = await store.countUnfinishedLiveTexts(targetDate);
    if (unfinished > 0) {
      await alertFn({
        title: "Some reminders may not have been sent",
        summary: `${unfinished} text(s) for ${targetDate} stopped part way. Check them in VoodooSMS.`,
      }).catch(() => {});
    }
  }

  const manualCheckReason = isRetry
    ? null
    : getManualCheckReason(getUkDateString(now), bankHolidays);
  if (manualCheckReason) {
    for (const councilSlug of manualCouncils) {
      await alertFn({
        title: `Check bin dates by hand: ${councilSlug}`,
        summary: `${manualCheckReason}. This council blocks automated checks. Look up each address on its site and fix any differences in /admin.`,
        url: getCouncilCheckUrl(councilSlug) ?? undefined,
      }).catch(() => {});
    }
  }

  return summary;
}
