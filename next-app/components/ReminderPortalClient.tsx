"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  deleteMyData,
  reportInaccurateReminder,
  toggleSubscription,
} from "@/app/r/[token]/actions";

type CategoryValue =
  | "wrong_day"
  | "wrong_bin"
  | "bank_holiday"
  | "missed_collection"
  | "other";

const CATEGORY_OPTIONS: Array<{ value: CategoryValue; label: string }> = [
  { value: "wrong_day", label: "Wrong day" },
  { value: "wrong_bin", label: "Wrong bin type" },
  { value: "bank_holiday", label: "Bank holiday shift" },
  { value: "missed_collection", label: "Already collected" },
  { value: "other", label: "Other issue" },
];

export function ReminderPortalClient({
  token,
  initialSubscribed,
  reportedDate,
}: {
  token: string;
  initialSubscribed: boolean;
  reportedDate: string | null;
}) {
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryValue>("wrong_bin");
  const [note, setNote] = useState("");
  const [feedbackStatus, setFeedbackStatus] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const [isSubscribed, setIsSubscribed] = useState(initialSubscribed);
  const [subMessage, setSubMessage] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);

  const [isPending, startTransition] = useTransition();

  if (deleted) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Your Data Has Been Deleted</CardTitle>
          <CardDescription>
            Your account, address, and SMS history have been permanently removed
            from Bin Day.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedbackStatus(null);
    setFeedbackError(null);
    startTransition(async () => {
      const res = await reportInaccurateReminder({
        token,
        category: selectedCategory,
        note: note.trim() || undefined,
      });
      if (!res.ok) {
        setFeedbackError(res.error);
        return;
      }
      setNote("");
      setFeedbackStatus(
        "Thanks — our monitoring system and maintainers have been alerted to investigate."
      );
    });
  }

  function handleToggleSubscription() {
    setSubMessage(null);
    const nextActive = !isSubscribed;
    startTransition(async () => {
      const res = await toggleSubscription({ token, active: nextActive });
      if (res.ok) {
        setIsSubscribed(res.active);
        setSubMessage(
          res.active
            ? "SMS reminders resumed."
            : "SMS reminders paused. You will not receive further texts."
        );
      }
    });
  }

  function handleDelete() {
    startTransition(async () => {
      const res = await deleteMyData({ token });
      if (res.ok) {
        setDeleted(true);
      }
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Report an Inaccurate Reminder</CardTitle>
          <CardDescription>
            {reportedDate
              ? `Flagging collection scheduled for ${reportedDate}.`
              : "Let us know if your council schedule or bin type looks off."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleReportSubmit} className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSelectedCategory(opt.value)}
                  className={`rounded-full border px-3 py-1.5 text-sm transition ${
                    selectedCategory === opt.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-secondary/40 text-foreground hover:bg-secondary"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <Label htmlFor="report-note">Optional note (e.g. expected bin)</Label>
              <textarea
                id="report-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="e.g. Council moved Friday collection to Monday due to bank holiday"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {feedbackError ? (
              <p className="text-sm text-destructive">{feedbackError}</p>
            ) : null}
            {feedbackStatus ? (
              <p className="text-sm text-emerald-400">{feedbackStatus}</p>
            ) : null}

            <Button type="submit" disabled={isPending} className="w-full">
              {isPending ? "Submitting..." : "Report Issue"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Subscription & Privacy</CardTitle>
          <CardDescription>
            Pause weekly texts anytime, or permanently erase your personal data.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {subMessage ? (
            <p className="text-sm text-emerald-400">{subMessage}</p>
          ) : null}

          <Button
            type="button"
            variant={isSubscribed ? "secondary" : "default"}
            onClick={handleToggleSubscription}
            disabled={isPending}
            className="w-full"
          >
            {isSubscribed ? "Pause / Unsubscribe from Texts" : "Resume Texts"}
          </Button>

          <div className="border-t pt-4">
            {!confirmDelete ? (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setConfirmDelete(true)}
                disabled={isPending}
                className="w-full"
              >
                Delete My Data (GDPR)
              </Button>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  This permanently deletes your phone number, address, and reminder
                  history.
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={handleDelete}
                    disabled={isPending}
                    className="flex-1"
                  >
                    Confirm Permanent Delete
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmDelete(false)}
                    disabled={isPending}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
