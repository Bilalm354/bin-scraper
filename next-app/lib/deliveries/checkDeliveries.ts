import { and, desc, eq, gte, isNotNull, isNull, or } from "drizzle-orm";
import { db } from "../../db";
import { notificationLogsTable, usersTable } from "../../db/schema";
import { postToAlertsChannel } from "../../functions/discord/postToAlertsChannel";
import { getSmsEnv } from "../env";
import { logError } from "../errors/logError";
import { toDeliveryStatus, type DeliveryStatus } from "./deliveryStatus";

const DAYS_TO_CHECK = 7;
const CHECKS_AT_ONCE = 3;
const MAX_PER_RUN = 100;

export interface UnsettledText {
  id: number;
  userId: number;
  councilSlug: string | null;
  providerMessageId: string;
}

export interface DeliveryStore {
  getUnsettledTexts(since: Date): Promise<UnsettledText[]>;
  saveDelivery(id: number, status: DeliveryStatus): Promise<void>;
}

const defaultStore: DeliveryStore = {
  async getUnsettledTexts(since) {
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
}

/** Saves whether recent texts arrived, and alerts about any that did not. */
export async function checkDeliveries({
  now = new Date(),
  store = defaultStore,
  fetchStatus = fetchDeliveryStatus,
  alertFn = postToAlertsChannel,
}: {
  now?: Date;
  store?: DeliveryStore;
  fetchStatus?: typeof fetchDeliveryStatus;
  alertFn?: typeof postToAlertsChannel;
} = {}): Promise<DeliverySummary | null> {
  if (getSmsEnv().SMS_MODE !== "live") return null;

  const since = new Date(now.getTime() - DAYS_TO_CHECK * 24 * 60 * 60 * 1000);
  const texts = await store.getUnsettledTexts(since);
  const summary: DeliverySummary = {
    checked: texts.length,
    delivered: 0,
    notDelivered: 0,
    pending: 0,
    errors: 0,
  };
  const missed: UnsettledText[] = [];
  let lastError: unknown;

  const queue = [...texts];
  await Promise.all(
    Array.from({ length: CHECKS_AT_ONCE }, async () => {
      for (let text = queue.shift(); text; text = queue.shift()) {
        try {
          const status = await fetchStatus(text.providerMessageId);
          await store.saveDelivery(text.id, status);
          if (status === "delivered") summary.delivered += 1;
          else if (status === "pending") summary.pending += 1;
          else {
            summary.notDelivered += 1;
            missed.push(text);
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
        .slice(0, 900)}.`,
    }).catch(() => {});
  }
  if (summary.errors > 0) {
    await logError("Could not read delivery reports", lastError, {
      count: summary.errors,
    });
    await alertFn({
      title: "Could not read delivery reports",
      summary: `${summary.errors} of ${summary.checked} checks failed. We will try again tomorrow.`,
    }).catch(() => {});
  }
  return summary;
}
