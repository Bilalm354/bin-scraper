"use server";

import { revalidatePath } from "next/cache";
import { issueCalendarToken } from "@/lib/calendar/calendarFeed";
import {
  eraseUserFromPortal,
  submitPortalFeedback,
  updatePortalSubscription,
  type FeedbackCategory,
} from "@/lib/reminders/portalService";

export async function reportInaccurateReminder(input: {
  token: string;
  category: FeedbackCategory;
  note?: string;
}) {
  const result = await submitPortalFeedback(input);
  if (result.ok) {
    revalidatePath(`/r/${input.token}`);
  }
  return result;
}

export async function toggleSubscription(input: {
  token: string;
  active: boolean;
}) {
  const result = await updatePortalSubscription(input);
  if (result.ok) {
    revalidatePath(`/r/${input.token}`);
  }
  return result;
}

export async function createCalendarLink({ token }: { token: string }) {
  return issueCalendarToken({ token, reset: false });
}

export async function resetCalendarLink({ token }: { token: string }) {
  return issueCalendarToken({ token, reset: true });
}

export async function deleteMyData(input: { token: string }) {
  return eraseUserFromPortal(input);
}
