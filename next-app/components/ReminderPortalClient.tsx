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
  isSettingUp,
  reportedDate,
}: {
  token: string;
  initialSubscribed: boolean;
  isSettingUp: boolean;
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
        <CardHeader className="px-5 py-6 sm:px-6">
          <CardTitle className="text-lg font-bold tracking-tight">
            Your Data Has Been Deleted
          </CardTitle>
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
        "Thanks, our monitoring system and maintainers have been alerted to investigate."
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
    <div className="space-y-4">
      {!isSettingUp ? (
        <Card>
          <CardHeader className="px-5 pt-5 pb-3 sm:px-6">
            <CardTitle className="text-lg font-bold tracking-tight">
              Report an Inaccurate Reminder
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              {reportedDate
                ? `Flagging collection scheduled for ${reportedDate}.`
                : "Let us know if your council schedule or bin type looks off."}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5 pb-5 sm:px-6">
            <form onSubmit={handleReportSubmit} className="space-y-3.5">
              <div className="flex flex-wrap gap-2">
                {CATEGORY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedCategory(opt.value)}
                    className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                      selectedCategory === opt.value
                        ? "border-blue-500 bg-blue-500/15 font-semibold text-blue-200"
                        : "border-border/70 bg-muted/60 font-medium text-foreground/85 hover:bg-secondary"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="report-note" className="text-xs font-medium">
                  Optional note (e.g. expected bin)
                </Label>
                <textarea
                  id="report-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="e.g. Council moved Friday collection to Monday due to bank holiday"
                  className="w-full rounded-xl border border-input bg-background/80 px-3 py-2.5 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 dark:bg-[#070D19]"
                />
              </div>

              {feedbackError ? (
                <p className="text-sm text-destructive">{feedbackError}</p>
              ) : null}
              {feedbackStatus ? (
                <p className="text-sm text-emerald-400">{feedbackStatus}</p>
              ) : null}

              <Button
                type="submit"
                variant="secondary"
                disabled={isPending}
                className="h-10 w-full rounded-xl border border-border/80 font-semibold"
              >
                {isPending ? "Submitting..." : "Report Issue"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="px-5 pt-5 pb-3 sm:px-6">
          <CardTitle className="text-lg font-bold tracking-tight">
            Subscription &amp; Privacy
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            {isSettingUp
              ? "You won't get reminders until your council is set up. You can erase your personal data anytime."
              : "Pause weekly texts anytime, or permanently erase your personal data."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3.5 px-5 pb-5 sm:px-6">
          {subMessage ? (
            <p className="text-sm text-emerald-400">{subMessage}</p>
          ) : null}

          {!isSettingUp ? (
            <Button
              type="button"
              variant={isSubscribed ? "secondary" : "default"}
              onClick={handleToggleSubscription}
              disabled={isPending}
              className="h-10 w-full rounded-xl border border-border/80 font-semibold"
            >
              {isSubscribed ? "Pause SMS Reminders" : "Resume SMS Reminders"}
            </Button>
          ) : null}

          <div className="border-t border-border/60 pt-3.5">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={isPending}
                className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-red-400/30 bg-transparent px-4 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/10 disabled:opacity-50"
              >
                Delete my data permanently (GDPR)
              </button>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-muted-foreground">
                  This permanently deletes your phone number, address, and
                  reminder history.
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={handleDelete}
                    disabled={isPending}
                    className="h-10 flex-1 rounded-xl font-semibold"
                  >
                    Confirm Permanent Delete
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmDelete(false)}
                    disabled={isPending}
                    className="h-10 rounded-xl"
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
