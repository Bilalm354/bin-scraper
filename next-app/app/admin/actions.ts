"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  feedbackReportsTable,
  holidayOverridesTable,
  recurrenceRulesTable,
  usersTable,
} from "@/db/schema";
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  requireAdminSession,
  verifyAdminPassword,
} from "@/lib/auth/adminAuth";
import { getAuthEnv } from "@/lib/env";
import { buildAddressKey } from "@/lib/normalize";

export async function loginAdminAction(
  _prevState: { error?: string } | null,
  formData: FormData
): Promise<{ error?: string }> {
  const password = String(formData.get("password") ?? "");
  const { adminPassword } = getAuthEnv();

  if (!adminPassword) {
    return {
      error: "ADMIN_PASSWORD is not configured on this server.",
    };
  }

  if (!verifyAdminPassword(password)) {
    return { error: "Invalid password." };
  }

  const token = createAdminSessionToken(adminPassword);
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 60 * 60,
  });

  redirect("/admin");
}

export async function logoutAdminAction() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);
  redirect("/admin/login");
}

export async function toggleUserActiveAction({
  userId,
  isActive,
}: {
  userId: number;
  isActive: boolean;
}) {
  await requireAdminSession();
  await db
    .update(usersTable)
    .set({
      isActive,
      unsubscribedAt: isActive ? null : new Date(),
      updatedAt: new Date(),
    })
    .where(eq(usersTable.id, userId));
  revalidatePath("/admin");
}

export async function updateUserConfigAction({
  userId,
  councilSlug,
  uprn,
  expectedWeekday,
}: {
  userId: number;
  councilSlug: string | null;
  uprn: string | null;
  expectedWeekday: number | null;
}) {
  await requireAdminSession();
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  if (!user) {
    throw new Error("User not found");
  }

  const cleanSlug = councilSlug?.trim() || null;
  const cleanUprn = uprn?.trim() || null;
  const addressKey = buildAddressKey({
    councilSlug: cleanSlug || "pending",
    uprn: cleanUprn,
    postcode: user.postcode,
    houseNumber: user.houseNumber,
  });

  await db
    .update(usersTable)
    .set({
      councilSlug: cleanSlug,
      uprn: cleanUprn,
      expectedWeekday,
      addressKey,
      updatedAt: new Date(),
    })
    .where(eq(usersTable.id, userId));

  revalidatePath("/admin");
}

export async function createRecurrenceRuleAction(input: {
  addressKey: string;
  councilSlug: string;
  binType: string;
  anchorDate: string;
  intervalDays: number;
  notes?: string;
}) {
  await requireAdminSession();
  await db.insert(recurrenceRulesTable).values({
    addressKey: input.addressKey.trim(),
    councilSlug: input.councilSlug.trim(),
    binType: input.binType.trim(),
    anchorDate: input.anchorDate.trim(),
    intervalDays: input.intervalDays,
    isActive: true,
    notes: input.notes?.trim() || null,
  });
  revalidatePath("/admin");
}

export async function toggleRecurrenceRuleAction({
  ruleId,
  isActive,
}: {
  ruleId: number;
  isActive: boolean;
}) {
  await requireAdminSession();
  await db
    .update(recurrenceRulesTable)
    .set({ isActive })
    .where(eq(recurrenceRulesTable.id, ruleId));
  revalidatePath("/admin");
}

export async function createHolidayOverrideAction(input: {
  councilSlug: string;
  originalDate: string;
  revisedDate: string;
  binType?: string;
  reason?: string;
  isConfirmed: boolean;
}) {
  await requireAdminSession();
  await db.insert(holidayOverridesTable).values({
    councilSlug: input.councilSlug.trim(),
    originalDate: input.originalDate.trim(),
    revisedDate: input.revisedDate.trim(),
    binType: input.binType?.trim() || null,
    reason: input.reason?.trim() || null,
    verifiedAt: input.isConfirmed ? new Date() : null,
  });
  revalidatePath("/admin");
}

export async function deleteHolidayOverrideAction({
  overrideId,
}: {
  overrideId: number;
}) {
  await requireAdminSession();
  await db
    .delete(holidayOverridesTable)
    .where(eq(holidayOverridesTable.id, overrideId));
  revalidatePath("/admin");
}

export async function resolveFeedbackReportAction({
  reportId,
}: {
  reportId: number;
}) {
  await requireAdminSession();
  await db
    .update(feedbackReportsTable)
    .set({ resolvedAt: new Date() })
    .where(eq(feedbackReportsTable.id, reportId));
  revalidatePath("/admin");
}
