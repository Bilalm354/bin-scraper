"use server";

import { revalidatePath } from "next/cache";
import {
  confirmPortalDates,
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

export async function confirmDates(input: { token: string }) {
  return confirmPortalDates(input);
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

export async function deleteMyData(input: { token: string }) {
  return eraseUserFromPortal(input);
}
