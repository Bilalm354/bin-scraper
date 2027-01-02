import { and, desc, eq, gte, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { notificationLogsTable, usersTable } from "../../db/schema";
import { postToAlertsChannel } from "../../functions/discord/postToAlertsChannel";
import { getSmsEnv } from "../env";
import { logError } from "../errors/logError";
import { toDeliveryStatus, type DeliveryStatus } from "./deliveryStatus";

const DAYS_TO_CHECK = 7;
const CHECKS_AT_ONCE = 3;
const MAX_PER_RUN = 100;
/** Leaves the evening run enough of its 60 seconds to send the texts. */
const EVENING_TIME_LIMIT_MS = 20_000;

export interface UnsettledText {
  id: number;
  userId: number;
  councilSlug: string | null;
  providerMessageId: string;
}

export interface DeliveryStore {
  /** With a collection date, only reminders for that collection. */
  getUnsettledTexts(
    since: Date,
    collectionDate?: string
  ): Promise<UnsettledText[]>;
  saveDelivery(id: number, status: DeliveryStatus): Promise<void>;
  /** Lets the retry run text this person again. False if it already has. */
  allowSecondText(text: UnsettledText): Promise<boolean>;
}

const defaultStore: DeliveryStore = {
  async getUnsettledTexts(since, collectionDate) {
    const rows = await db
      .select({
        id: notificationLogsTable.id,
        userId: notificationLogsTable.userId,
        councilSlug: usersTable.councilSlug,
        providerMessageId: notificationLogsTable.providerMessageId,
      })
      .from(notificationLogsTable)
      .innerJoin(usersTable, eq(notificationLogsTable.userId, usersTable.id))
      .where(
        and(
          eq(notificationLogsTable.mode, "live"),
          eq(notificationLogsTable.status, "sent"),
          isNotNull(notificationLogsTable.providerMessageId),
          gte(notificationLogsTable.sentAt, since),
          collectionDate
            ? eq(notificationLogsTable.collectionDate, collectionDate)
            : undefined,
          or(
            isNull(notificationLogsTable.deliveryStatus),
            eq(notificationLogsTable.deliveryStatus, "pending")
          )
        )
      )
      .orderBy(desc(notificationLogsTable.id))
      .limit(MAX_PER_RUN);
    return rows.flatMap(({ providerMessageId, ...row }) =>
      providerMessageId ? [{ ...row, providerMessageId }] : []
    );
  },

  async saveDelivery(id, status) {
    await db
      .update(notificationLogsTable)
      .set({ deliveryStatus: status, deliveryCheckedAt: new Date() })
      .where(eq(notificationLogsTable.id, id));
  },

  async allowSecondText({ id }) {
    // The database allows one sent text per person and date. Marking this one
    // failed frees that place, unless an earlier text already used the chance.
    const updated = await db
      .update(notificationLogsTable)
      .set({ status: "failed", error: "Not delivered" })
      .where(
        and(
          eq(notificationLogsTable.id, id),
          eq(notificationLogsTable.status, "sent"),
          eq(notificationLogsTable.deliveryStatus, "not_delivered"),
          sql`not exists (
            select 1 from notification_logs earlier
            where earlier.user_id = ${notificationLogsTable.userId}
              and earlier.collection_date = ${notificationLogsTable.collectionDate}
              and earlier.id <> ${notificationLogsTable.id}
              and earlier.delivery_status = 'not_delivered'
          )`
        )
      )
      .returning({ id: notificationLogsTable.id });
    return updated.length > 0;
  },
};

/** Asks VoodooSMS about one text. Its reply holds the number, so never log it. */
export async function fetchDeliveryStatus(
  messageId: string
): Promise<DeliveryStatus> {
  const { VOODOO_SMS_API_KEY } = getSmsEnv();
  const response = await fetch(
    `https://api.voodoosms.com/report?message_id=${encodeURIComponent(messageId)}`,
    {
      headers: { Authorization: `Bearer ${VOODOO_SMS_API_KEY}` },
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (!response.ok) throw new Error(`Voodoo report HTTP ${response.status}`);
  const body = (await response.json()) as {
    report?: Array<{ message_id?: string; status?: string }>;
  };
  if (!Array.isArray(body?.report)) {
    throw new Error("Voodoo report had an unexpected format");
  }
  const entry = body.report.find((r) => r.message_id === messageId);
  // An empty report only means there is no news yet. Another text's is a bug.
  if (!entry && body.report.length > 0) {
    throw new Error("Voodoo report was for a different text");
  }
  return toDeliveryStatus(entry?.status);
}

export interface DeliverySummary {
  checked: number;
  delivered: number;
  notDelivered: number;
  pending: number;
  errors: number;
  /** Of `notDelivered`, people the retry run may now text again. */
  toResend: number;
}

/**
 * Saves whether recent texts arrived, and alerts about any that did not.
 *
 * With `resendFor`, checks only the reminders for that collection date, and
 * lets the retry run text people whose reminder did not arrive once more.
 */
export async function checkDeliveries({
  now = new Date(),
  resendFor,
  store = defaultStore,
  fetchStatus = fetchDeliveryStatus,
  alertFn = postToAlertsChannel,
}: {
  now?: Date;
  resendFor?: string;
  store?: DeliveryStore;
  fetchStatus?: typeof fetchDeliveryStatus;
  alertFn?: typeof postToAlertsChannel;
} = {}): Promise<DeliverySummary | null> {
  if (getSmsEnv().SMS_MODE !== "live") return null;

  const since = new Date(now.getTime() - DAYS_TO_CHECK * 24 * 60 * 60 * 1000);
  const texts = await store.getUnsettledTexts(since, resendFor);
  const stopAt = resendFor ? Date.now() + EVENING_TIME_LIMIT_MS : Infinity;
  const summary: DeliverySummary = {
    checked: texts.length,
    delivered: 0,
    notDelivered: 0,
    pending: 0,
    errors: 0,
    toResend: 0,
  };
  const missed: UnsettledText[] = [];
  let lastError: unknown;

  const queue = [...texts];
  await Promise.all(
    Array.from({ length: CHECKS_AT_ONCE }, async () => {
      for (let text = queue.shift(); text; text = queue.shift()) {
        if (Date.now() > stopAt) return;
        try {
          const status = await fetchStatus(text.providerMessageId);
          await store.saveDelivery(text.id, status);
          if (status === "delivered") summary.delivered += 1;
          else if (status === "pending") summary.pending += 1;
          else {
            summary.notDelivered += 1;
            missed.push(text);
            if (resendFor && (await store.allowSecondText(text))) {
              summary.toResend += 1;
            }
          }
        } catch (error) {
          summary.errors += 1;
          lastError = error;
        }
      }
    })
  );

  if (missed.length > 0) {
    await alertFn({
      title: "Some texts were not delivered",
      summary: `${missed.length} text(s) did not reach the phone: ${missed
        .map((t) => `user ${t.userId} (${t.councilSlug ?? "unknown"})`)
        .join(", ")
        .slice(0, 900)}.${
        summary.toResend > 0 ? ` Texting ${summary.toResend} again now.` : ""
      }`,
    }).catch(() => {});
  }
  if (summary.errors > 0) {
    await logError("Could not read delivery reports", lastError, {
      count: summary.errors,
    });
    await alertFn({
      title: "Could not read delivery reports",
      summary: `${summary.errors} of ${summary.checked} checks failed. We will check again in the morning.`,
    }).catch(() => {});
  }
  return summary;
}
