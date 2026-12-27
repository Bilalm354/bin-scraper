import { z } from "zod";
import { and, asc, eq, gte } from "drizzle-orm";
import { db } from "../../db";
import {
  feedbackReportsTable,
  notificationLogsTable,
  upcomingCollectionsTable,
  usersTable,
} from "../../db/schema";
import { postToAlertsChannel } from "../../functions/discord/postToAlertsChannel";
import { findCouncilByLegacyWebsite, findCouncilBySlug } from "../councils/resolveCouncil";
import { getUkDateString } from "../date/ukDate";
import { createOrUpdateIssue, redactPotentialPii } from "../github/createOrUpdateIssue";
import { buildAddressKey, extractPostcodeOutcode, maskPhoneForDisplay, stripInvisibleChars } from "../normalize";

export const FEEDBACK_CATEGORIES = [
  "wrong_day",
  "wrong_bin",
  "bank_holiday",
  "missed_collection",
  "other",
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

/** Saved when someone says their dates are right. Not a problem report. */
export const DATES_CONFIRMED = "dates_confirmed";

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  wrong_day: "Wrong collection day",
  wrong_bin: "Wrong bin colour/type",
  bank_holiday: "Bank holiday change",
  missed_collection: "Already collected / missed",
  other: "Other issue",
};

export const reportFeedbackSchema = z.object({
  token: z.string().min(4).max(128),
  category: z.enum(FEEDBACK_CATEGORIES),
  note: z
    .string()
    .transform((v) => stripInvisibleChars(v))
    .pipe(z.string().max(500, "Note must be 500 characters or fewer"))
    .optional(),
});

export interface ResolvedPortalContext {
  user: {
    id: number;
    phone: string;
    postcode: string;
    houseNumber: string;
    uprn: string | null;
    councilSlug: string | null;
    councilWebsite: string | null;
    addressKey: string | null;
    isActive: boolean | null;
    unsubscribedAt: Date | null;
  };
  notificationLog: {
    id: number;
    collectionDate: string;
    message: string;
  } | null;
}

export interface PortalStore {
  resolveByToken(token: string): Promise<ResolvedPortalContext | null>;
  getUpcomingCollections(
    addressKey: string,
    fromDate: string
  ): Promise<Array<{ collectionDate: string; binTypes: string[] }>>;
  insertFeedbackReport(data: {
    notificationLogId: number | null;
    userId: number;
    councilSlug: string;
    collectionDate: string | null;
    category: FeedbackCategory | typeof DATES_CONFIRMED;
    note: string | null;
    /** Set when there is nothing for us to follow up. */
    resolvedAt?: Date;
  }): Promise<{ id: number }>;
  attachGithubIssueUrl(reportId: number, issueUrl: string): Promise<void>;
  setUserSubscription(userId: number, active: boolean): Promise<void>;
  deleteUser(userId: number): Promise<void>;
}

export const defaultPortalStore: PortalStore = {
  async resolveByToken(token: string) {
    const cleanToken = token.trim();
    if (!cleanToken) return null;

    const [logRow] = await db
      .select({
        id: notificationLogsTable.id,
        userId: notificationLogsTable.userId,
        collectionDate: notificationLogsTable.collectionDate,
        message: notificationLogsTable.message,
      })
      .from(notificationLogsTable)
      .where(eq(notificationLogsTable.reportToken, cleanToken))
      .limit(1);

    if (logRow) {
      const [user] = await db
        .select({
          id: usersTable.id,
          phone: usersTable.phone,
          postcode: usersTable.postcode,
          houseNumber: usersTable.houseNumber,
          uprn: usersTable.uprn,
          councilSlug: usersTable.councilSlug,
          councilWebsite: usersTable.councilWebsite,
          addressKey: usersTable.addressKey,
          isActive: usersTable.isActive,
          unsubscribedAt: usersTable.unsubscribedAt,
        })
        .from(usersTable)
        .where(eq(usersTable.id, logRow.userId))
        .limit(1);

      if (!user) return null;
      return {
        user,
        notificationLog: {
          id: logRow.id,
          collectionDate: logRow.collectionDate,
          message: logRow.message,
        },
      };
    }

    const [userByManage] = await db
      .select({
        id: usersTable.id,
        phone: usersTable.phone,
        postcode: usersTable.postcode,
        houseNumber: usersTable.houseNumber,
        uprn: usersTable.uprn,
        councilSlug: usersTable.councilSlug,
        councilWebsite: usersTable.councilWebsite,
        addressKey: usersTable.addressKey,
        isActive: usersTable.isActive,
        unsubscribedAt: usersTable.unsubscribedAt,
      })
      .from(usersTable)
      .where(eq(usersTable.manageToken, cleanToken))
      .limit(1);

    if (!userByManage) return null;
    return { user: userByManage, notificationLog: null };
  },

  async getUpcomingCollections(addressKey: string, fromDate: string) {
    return db
      .select({
        collectionDate: upcomingCollectionsTable.collectionDate,
        binTypes: upcomingCollectionsTable.binTypes,
      })
      .from(upcomingCollectionsTable)
      .where(
        and(
          eq(upcomingCollectionsTable.addressKey, addressKey),
          gte(upcomingCollectionsTable.collectionDate, fromDate)
        )
      )
      .orderBy(asc(upcomingCollectionsTable.collectionDate))
      .limit(4);
  },

  async insertFeedbackReport(data) {
    const [inserted] = await db
      .insert(feedbackReportsTable)
      .values({
        notificationLogId: data.notificationLogId,
        userId: data.userId,
        councilSlug: data.councilSlug,
        collectionDate: data.collectionDate,
        category: data.category,
        note: data.note,
        resolvedAt: data.resolvedAt ?? null,
      })
      .returning({ id: feedbackReportsTable.id });
    return inserted;
  },

  async attachGithubIssueUrl(reportId: number, issueUrl: string) {
    await db
      .update(feedbackReportsTable)
      .set({ githubIssueUrl: issueUrl })
      .where(eq(feedbackReportsTable.id, reportId));
  },

  async setUserSubscription(userId: number, active: boolean) {
    await db
      .update(usersTable)
      .set({
        isActive: active,
        unsubscribedAt: active ? null : new Date(),
        updatedAt: new Date(),
      })
      .where(eq(usersTable.id, userId));
  },

  async deleteUser(userId: number) {
    await db.delete(usersTable).where(eq(usersTable.id, userId));
  },
};

export interface PortalViewData {
  maskedPhone: string;
  outcode: string;
  councilName: string;
  councilSlug: string;
  isSubscribed: boolean;
  /** Signed up, but we cannot text them until their council is set up. */
  isSettingUp: boolean;
  reportedDate: string | null;
  upcoming: Array<{ collectionDate: string; binTypes: string[] }>;
}

export async function loadPortalView(
  token: string,
  store: PortalStore = defaultPortalStore
): Promise<PortalViewData | null> {
  const ctx = await store.resolveByToken(token);
  if (!ctx) return null;

  const { user, notificationLog } = ctx;
  const council =
    (user.councilSlug ? findCouncilBySlug(user.councilSlug) : null) ??
    findCouncilByLegacyWebsite(user.councilWebsite);
  const councilSlug = council?.councilSlug ?? user.councilSlug ?? "pending";
  const councilName = council?.name ?? "Pending council setup";

  const addressKey =
    user.addressKey ||
    buildAddressKey({
      councilSlug,
      uprn: user.uprn,
      postcode: user.postcode,
      houseNumber: user.houseNumber,
    });

  const upcoming = await store.getUpcomingCollections(
    addressKey,
    getUkDateString()
  );

  return {
    maskedPhone: maskPhoneForDisplay(user.phone),
    outcode: extractPostcodeOutcode(user.postcode),
    councilName,
    councilSlug,
    isSubscribed: Boolean(user.isActive) && !user.unsubscribedAt,
    isSettingUp: !user.isActive && !user.unsubscribedAt,
    reportedDate: notificationLog?.collectionDate ?? null,
    upcoming,
  };
}

export async function submitPortalFeedback(
  input: { token: string; category: FeedbackCategory; note?: string },
  deps: {
    store?: PortalStore;
    createIssueFn?: typeof createOrUpdateIssue;
    alertFn?: typeof postToAlertsChannel;
  } = {}
): Promise<{ ok: true; issueUrl?: string } | { ok: false; error: string }> {
  const parsed = reportFeedbackSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid report details.",
    };
  }

  const store = deps.store ?? defaultPortalStore;
  const createIssueFn = deps.createIssueFn ?? createOrUpdateIssue;
  const alertFn = deps.alertFn ?? postToAlertsChannel;

  const ctx = await store.resolveByToken(parsed.data.token);
  if (!ctx) {
    return { ok: false, error: "This management link is invalid or expired." };
  }

  const council =
    (ctx.user.councilSlug ? findCouncilBySlug(ctx.user.councilSlug) : null) ??
    findCouncilByLegacyWebsite(ctx.user.councilWebsite);
  const councilSlug = council?.councilSlug ?? ctx.user.councilSlug ?? "unknown";
  const collectionDate = ctx.notificationLog?.collectionDate ?? null;
  const sanitizedNote = parsed.data.note
    ? redactPotentialPii(parsed.data.note)
    : null;

  const report = await store.insertFeedbackReport({
    notificationLogId: ctx.notificationLog?.id ?? null,
    userId: ctx.user.id,
    councilSlug,
    collectionDate,
    category: parsed.data.category,
    note: sanitizedNote,
  });

  const categoryLabel = FEEDBACK_CATEGORY_LABELS[parsed.data.category];
  let issueUrl: string | undefined;

  try {
    const issueResult = await createIssueFn({
      title: `Inaccurate bin reminder reported: ${councilSlug} (${categoryLabel})`,
      body: [
        "A user reported an inaccurate reminder via the self-serve portal.",
        "",
        `- **Council:** \`${councilSlug}\``,
        `- **Category:** ${categoryLabel} (\`${parsed.data.category}\`)`,
        `- **Collection Date:** ${collectionDate ?? "not tied to specific reminder"}`,
        `- **User Note:** ${sanitizedNote ? sanitizedNote : "_none provided_"}`,
        "",
        "_Zero PII included by design._",
      ].join("\n"),
      labels: ["inaccurate-report"],
      dedupKey: `report:${councilSlug}:${collectionDate ?? "general"}`,
    });
    issueUrl = issueResult.issueUrl;
    if (issueUrl) {
      await store.attachGithubIssueUrl(report.id, issueUrl).catch(() => {});
    }
  } catch (err) {
    console.error({
      msg: "Failed creating GitHub issue for inaccurate reminder report",
      councilSlug,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  await alertFn({
    title: "Inaccurate Reminder Reported",
    summary: `Council \`${councilSlug}\`: ${categoryLabel}${
      collectionDate ? ` (${collectionDate})` : ""
    }`,
    url: issueUrl,
    fields: [
      { name: "Council", value: councilSlug, inline: true },
      { name: "Category", value: categoryLabel, inline: true },
    ],
  }).catch(() => {});

  return { ok: true, issueUrl };
}

/** Records that someone checked their dates and they were right. */
export async function confirmPortalDates(
  { token }: { token: string },
  store: PortalStore = defaultPortalStore
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await store.resolveByToken(token);
  if (!ctx) {
    return { ok: false, error: "This management link is invalid or expired." };
  }
  await store.insertFeedbackReport({
    notificationLogId: ctx.notificationLog?.id ?? null,
    userId: ctx.user.id,
    councilSlug: ctx.user.councilSlug ?? "unknown",
    collectionDate: ctx.notificationLog?.collectionDate ?? null,
    category: DATES_CONFIRMED,
    note: null,
    resolvedAt: new Date(),
  });
  return { ok: true };
}

export async function updatePortalSubscription(
  { token, active }: { token: string; active: boolean },
  store: PortalStore = defaultPortalStore
): Promise<{ ok: true; active: boolean } | { ok: false; error: string }> {
  const ctx = await store.resolveByToken(token);
  if (!ctx) {
    return { ok: false, error: "This management link is invalid or expired." };
  }

  await store.setUserSubscription(ctx.user.id, active);
  return { ok: true, active };
}

export async function eraseUserFromPortal(
  { token }: { token: string },
  store: PortalStore = defaultPortalStore
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await store.resolveByToken(token);
  if (!ctx) {
    return { ok: false, error: "This management link is invalid or expired." };
  }

  await store.deleteUser(ctx.user.id);
  return { ok: true };
}
