import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";
import { db } from "@/db";
import {
  feedbackReportsTable,
  holidayOverridesTable,
  recurrenceRulesTable,
  syncRunsTable,
  usersTable,
} from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth/adminAuth";
import { extractPostcodeOutcode, maskPhoneForDisplay } from "@/lib/normalize";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    redirect("/admin/login");
  }

  const [users, rules, overrides, reports, syncRuns] = await Promise.all([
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
  ]);

  return (
    <AdminDashboardClient
      users={users.map((u) => ({
        id: u.id,
        maskedPhone: maskPhoneForDisplay(u.phone),
        outcode: extractPostcodeOutcode(u.postcode),
        councilSlug: u.councilSlug,
        uprn: u.uprn,
        addressKey: u.addressKey,
        isActive: Boolean(u.isActive) && !u.unsubscribedAt,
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
    />
  );
}
