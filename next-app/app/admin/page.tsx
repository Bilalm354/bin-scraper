import { asc, desc, eq, gte } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";
import { db } from "@/db";
import {
  feedbackReportsTable,
  holidayOverridesTable,
  notificationLogsTable,
  recurrenceRulesTable,
  syncRunsTable,
  upcomingCollectionsTable,
  usersTable,
} from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth/adminAuth";
import { countBlocksSince } from "@/lib/auth/botCheckBlocks";
import {
  countRecentOtps,
  MAX_GLOBAL_OTPS_PER_DAY,
  MAX_GLOBAL_OTPS_PER_HOUR,
} from "@/lib/auth/otpLimits";
import {
  getSmsCredits,
  LOW_SMS_CREDITS,
  LOW_SMS_DAYS,
} from "@/functions/smsBalance";
import { getRecentErrors, logError } from "@/lib/errors/logError";
import { getDaysLeft } from "@/lib/credits/daysLeft";
import { getFailingNumbers } from "@/lib/deliveries/failingNumbers";
import { getUkDateString } from "@/lib/date/ukDate";
import { extractPostcodeOutcode, maskPhoneForDisplay } from "@/lib/normalize";
import { countVisitsBySource, getRecentVisits } from "@/lib/visits/siteVisits";
import { summariseSources } from "@/lib/visits/sourceSummary";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    redirect("/admin/login");
  }

  const todayUk = getUkDateString();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    users,
    rules,
    overrides,
    reports,
    syncRuns,
    notifications,
    upcomingCollections,
    signUpCodes,
    botBlocks,
    visitCounts,
    recentVisits,
    smsCredits,
    appErrors,
    failingNumbers,
  ] = await Promise.all([
    db.select().from(usersTable).orderBy(desc(usersTable.id)),
    db
      .select()
      .from(recurrenceRulesTable)
      .orderBy(desc(recurrenceRulesTable.id)),
    db
      .select()
      .from(holidayOverridesTable)
      .orderBy(desc(holidayOverridesTable.originalDate)),
    db
      .select()
      .from(feedbackReportsTable)
      .orderBy(desc(feedbackReportsTable.createdAt))
      .limit(50),
    db
      .select()
      .from(syncRunsTable)
      .orderBy(desc(syncRunsTable.createdAt))
      .limit(25),
    db
      .select({
        id: notificationLogsTable.id,
        userId: notificationLogsTable.userId,
        councilSlug: usersTable.councilSlug,
        collectionDate: notificationLogsTable.collectionDate,
        mode: notificationLogsTable.mode,
        status: notificationLogsTable.status,
        segments: notificationLogsTable.segments,
        binCount: notificationLogsTable.binCount,
        error: notificationLogsTable.error,
        deliveryStatus: notificationLogsTable.deliveryStatus,
        sentAt: notificationLogsTable.sentAt,
      })
      .from(notificationLogsTable)
      .leftJoin(usersTable, eq(notificationLogsTable.userId, usersTable.id))
      .orderBy(
        desc(notificationLogsTable.sentAt),
        desc(notificationLogsTable.id)
      )
      .limit(30),
    db
      .select({
        id: upcomingCollectionsTable.id,
        councilSlug: upcomingCollectionsTable.councilSlug,
        collectionDate: upcomingCollectionsTable.collectionDate,
        binTypes: upcomingCollectionsTable.binTypes,
        source: upcomingCollectionsTable.source,
        fetchedAt: upcomingCollectionsTable.fetchedAt,
      })
      .from(upcomingCollectionsTable)
      .where(gte(upcomingCollectionsTable.collectionDate, todayUk))
      .orderBy(
        asc(upcomingCollectionsTable.collectionDate),
        asc(upcomingCollectionsTable.councilSlug)
      )
      .limit(80),
    countRecentOtps(),
    countBlocksSince(new Date(Date.now() - 24 * 60 * 60 * 1000)),
    countVisitsBySource(thirtyDaysAgo),
    getRecentVisits(10),
    // Keep the page usable when VoodooSMS is slow or down.
    getSmsCredits(3_000).catch(async (error) => {
      await logError("Could not show the SMS balance", error);
      return null;
    }),
    getRecentErrors(25),
    getFailingNumbers(),
  ]);

  const smsDaysLeft =
    smsCredits === null
      ? null
      : await getDaysLeft(smsCredits).catch(async (error) => {
          await logError("Could not estimate how long SMS credits will last", error);
          return null;
        });

  const missedInARow = new Map(
    failingNumbers.map((f) => [f.userId, f.missedInARow])
  );

  return (
    <AdminDashboardClient
      signUpCodes={{
        ...signUpCodes,
        botBlocks,
        maxPerHour: MAX_GLOBAL_OTPS_PER_HOUR,
        maxPerDay: MAX_GLOBAL_OTPS_PER_DAY,
      }}
      smsCredits={{
        left: smsCredits,
        days: smsDaysLeft,
        isLow:
          smsCredits !== null &&
          (smsCredits < LOW_SMS_CREDITS ||
            (smsDaysLeft !== null && smsDaysLeft < LOW_SMS_DAYS)),
      }}
      sources={summariseSources(
        visitCounts,
        users
          .filter((u) => u.createdAt >= thirtyDaysAgo)
          .map((u) => u.signupSource)
      )}
      recentVisits={recentVisits.map((v) => ({
        id: v.id,
        source: v.source,
        referrerHost: v.referrerHost,
        landingPath: v.landingPath,
        device: v.device,
        createdAt: v.createdAt.toISOString(),
      }))}
      users={users.map((u) => ({
        id: u.id,
        maskedPhone: maskPhoneForDisplay(u.phone),
        missedInARow: missedInARow.get(u.id) ?? null,
        outcode: extractPostcodeOutcode(u.postcode),
        councilSlug: u.councilSlug,
        uprn: u.uprn,
        addressKey: u.addressKey,
        isActive: Boolean(u.isActive) && !u.unsubscribedAt,
        signupSource: u.signupSource,
        heardFrom: u.heardFrom,
        expectedWeekday: u.expectedWeekday,
        nextDue: u.binIsNextDueOnTimestamp
          ? u.binIsNextDueOnTimestamp.toISOString().slice(0, 10)
          : null,
      }))}
      rules={rules.map((r) => ({
        id: r.id,
        addressKey: r.addressKey,
        councilSlug: r.councilSlug,
        binType: r.binType,
        anchorDate: r.anchorDate,
        intervalDays: r.intervalDays,
        isActive: r.isActive,
        notes: r.notes,
      }))}
      overrides={overrides.map((o) => ({
        id: o.id,
        councilSlug: o.councilSlug,
        originalDate: o.originalDate,
        revisedDate: o.revisedDate,
        binType: o.binType,
        reason: o.reason,
        isConfirmed: o.verifiedAt !== null,
      }))}
      reports={reports.map((rep) => ({
        id: rep.id,
        userId: rep.userId,
        councilSlug: rep.councilSlug,
        collectionDate: rep.collectionDate,
        category: rep.category,
        note: rep.note,
        githubIssueUrl: rep.githubIssueUrl,
        resolvedAt: rep.resolvedAt ? rep.resolvedAt.toISOString() : null,
        createdAt: rep.createdAt.toISOString(),
      }))}
      syncRuns={syncRuns.map((s) => ({
        id: s.id,
        councilSlug: s.councilSlug,
        provider: s.provider,
        status: s.status,
        error: s.error,
        durationMs: s.durationMs,
        createdAt: s.createdAt.toISOString(),
      }))}
      notifications={notifications.map((n) => ({
        id: n.id,
        userId: n.userId,
        councilSlug: n.councilSlug,
        collectionDate: n.collectionDate,
        mode: n.mode,
        status: n.status,
        segments: n.segments,
        binCount: n.binCount,
        error: n.error,
        deliveryStatus: n.deliveryStatus,
        sentAt: n.sentAt.toISOString(),
      }))}
      appErrors={appErrors.map((e) => ({
        id: e.id,
        message: e.message,
        detail: e.detail,
        userId: e.userId,
        createdAt: e.createdAt.toISOString(),
      }))}
      upcomingCollections={upcomingCollections.map((c) => ({
        id: c.id,
        councilSlug: c.councilSlug,
        collectionDate: c.collectionDate,
        binTypes: c.binTypes,
        source: c.source,
        fetchedAt: c.fetchedAt.toISOString(),
      }))}
    />
  );
}
