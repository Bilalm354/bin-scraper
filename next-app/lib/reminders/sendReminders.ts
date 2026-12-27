import crypto from "node:crypto";
import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { db } from "../../db";
import {
  notificationLogsTable,
  upcomingCollectionsTable,
  usersTable,
} from "../../db/schema";
import { postToAlertsChannel } from "../../functions/discord/postToAlertsChannel";
import { sendSms, type SendSmsResult } from "../../functions/sendSms";
import { findCouncilByLegacyWebsite } from "../councils/resolveCouncil";
import { getUkTomorrowDateString } from "../date/ukDate";
import { getAppEnv, getSmsEnv, type SmsMode } from "../env";
import { buildAddressKey } from "../normalize";
import { formatReminderSms } from "./formatReminderSms";
import {
  patternWindow,
  planForTomorrow,
  type DatedCollection,
} from "./movedCollections";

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
  getAlreadySentLiveUserIds(collectionDate: string): Promise<Set<number>>;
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
}

export interface SendRemindersDeps {
  now?: Date;
  store?: SendRemindersStore;
  sendSmsFn?: (opts: {
    to: string;
    message: string;
    userId?: number;
    collectionDate?: string;
  }) => Promise<SendSmsResult>;
  alertFn?: typeof postToAlertsChannel;
  generateToken?: () => string;
}

export async function sendReminders(
  deps: SendRemindersDeps = {}
): Promise<SendRemindersSummary> {
  const now = deps.now ?? new Date();
  const store = deps.store ?? defaultStore;
  const sendSmsFn = deps.sendSmsFn ?? sendSms;
  const alertFn = deps.alertFn ?? postToAlertsChannel;
  const generateToken =
    deps.generateToken ?? (() => crypto.randomBytes(8).toString("base64url"));

  const { SMS_MODE } = getSmsEnv();
  const { NEXT_PUBLIC_APP_URL } = getAppEnv();
  const targetDate = getUkTomorrowDateString(now);
  const window = patternWindow(targetDate);

  const [activeUsers, collections, alreadySentIds] = await Promise.all([
    store.getActiveUsers(),
    store.getCollectionsBetween(window.from, window.to),
    store.getAlreadySentLiveUserIds(targetDate),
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
  };

  for (const user of activeUsers) {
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

    const plan = planForTomorrow({
      collections: collectionsByAddress.get(addrKey) ?? [],
      tomorrow: targetDate,
      expectedWeekday: user.expectedWeekday,
    });
    if (!plan) {
      continue;
    }

    summary.targeted += 1;
    if (plan.binTypes.length === 0) {
      summary.movedNotices += 1;
    }

    if (alreadySentIds.has(user.id)) {
      summary.skippedAlreadySent += 1;
      continue;
    }

    const reportToken = generateToken();
    const { message, segments } = formatReminderSms({
      ...plan,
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
        continue;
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
      continue;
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
      continue;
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
  }

  if (summary.failed > 0) {
    await alertFn({
      title: "Nightly Reminder Failures",
      summary: `${summary.failed} reminder(s) failed for collection date ${targetDate}.`,
      fields: [
        { name: "Targeted", value: String(summary.targeted), inline: true },
        { name: "Sent", value: String(summary.sent), inline: true },
        { name: "Failed", value: String(summary.failed), inline: true },
      ],
    }).catch(() => {});
  }

  return summary;
}
