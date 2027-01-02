"use client";

import { useState, useTransition } from "react";
import {
  createHolidayOverrideAction,
  createRecurrenceRuleAction,
  deleteHolidayOverrideAction,
  logoutAdminAction,
  resolveFeedbackReportAction,
  toggleRecurrenceRuleAction,
  toggleUserActiveAction,
  updateUserConfigAction,
} from "@/app/admin/actions";
import { AdminVisitSources, type AdminVisitRow } from "@/components/AdminVisitSources";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deliveryLabel } from "@/lib/deliveries/deliveryStatus";
import { HEARD_FROM_OPTIONS, isHeardFrom } from "@/lib/visits/heardFrom";
import type { SourceSummaryRow } from "@/lib/visits/sourceSummary";
import { sourceLabel } from "@/lib/visits/visitSource";

export interface AdminUserRow {
  id: number;
  maskedPhone: string;
  /** Set when the latest reminders all failed to arrive. */
  missedInARow: number | null;
  outcode: string;
  councilSlug: string | null;
  uprn: string | null;
  addressKey: string | null;
  isActive: boolean;
  expectedWeekday: number | null;
  nextDue: string | null;
  signupSource: string | null;
  heardFrom: string | null;
}

export interface AdminRecurrenceRow {
  id: number;
  addressKey: string;
  councilSlug: string;
  binType: string;
  anchorDate: string;
  intervalDays: number;
  isActive: boolean;
  notes: string | null;
}

export interface AdminHolidayRow {
  id: number;
  councilSlug: string;
  originalDate: string;
  revisedDate: string;
  binType: string | null;
  reason: string | null;
  isConfirmed: boolean;
}

export interface AdminReportRow {
  id: number;
  userId: number;
  councilSlug: string | null;
  collectionDate: string | null;
  category: string;
  note: string | null;
  githubIssueUrl: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface AdminSyncRow {
  id: number;
  councilSlug: string;
  provider: string;
  status: string;
  error: string | null;
  durationMs: number | null;
  createdAt: string;
}

export interface AdminNotificationRow {
  id: number;
  userId: number;
  councilSlug: string | null;
  collectionDate: string;
  mode: string;
  status: string;
  segments: number;
  binCount: number | null;
  error: string | null;
  deliveryStatus: string | null;
  sentAt: string;
}

export interface AdminErrorRow {
  id: number;
  message: string;
  detail: string | null;
  userId: number | null;
  createdAt: string;
}

export interface AdminUpcomingCollectionRow {
  id: number;
  councilSlug: string;
  collectionDate: string;
  binTypes: string[];
  source: string;
  fetchedAt: string;
}

export interface AdminSignUpCodes {
  lastHour: number;
  lastDay: number;
  /** Attempts stopped by the bot check in the last 24 hours. */
  botBlocks: number;
  maxPerHour: number;
  maxPerDay: number;
}

const TONE_CLASSES = {
  good: "bg-emerald-500/15 text-emerald-400",
  bad: "bg-rose-500/15 text-rose-400",
  neutral: "bg-muted text-muted-foreground",
};

export function AdminDashboardClient({
  signUpCodes,
  smsCredits,
  sources,
  recentVisits,
  users,
  rules,
  overrides,
  reports,
  syncRuns,
  notifications,
  appErrors,
  upcomingCollections,
}: {
  signUpCodes: AdminSignUpCodes;
  /** `left` is null when the balance could not be read. */
  smsCredits: { left: number | null; days: number | null; isLow: boolean };
  sources: SourceSummaryRow[];
  recentVisits: AdminVisitRow[];
  users: AdminUserRow[];
  rules: AdminRecurrenceRow[];
  overrides: AdminHolidayRow[];
  reports: AdminReportRow[];
  syncRuns: AdminSyncRow[];
  notifications: AdminNotificationRow[];
  appErrors: AdminErrorRow[];
  upcomingCollections: AdminUpcomingCollectionRow[];
}) {
  const [isPending, startTransition] = useTransition();
  const [editingUser, setEditingUser] = useState<number | null>(null);
  const [editSlug, setEditSlug] = useState("");
  const [editUprn, setEditUprn] = useState("");
  const [editWeekday, setEditWeekday] = useState("");

  // Recurrence form state
  const [ruleAddrKey, setRuleAddrKey] = useState("");
  const [ruleCouncil, setRuleCouncil] = useState("boston");
  const [ruleBinType, setRuleBinType] = useState("Green Refuse Bin");
  const [ruleAnchorDate, setRuleAnchorDate] = useState("");
  const [ruleIntervalDays, setRuleIntervalDays] = useState(14);
  const [ruleNotes, setRuleNotes] = useState("");

  // Holiday override form state
  const [holCouncil, setHolCouncil] = useState("boston");
  const [holOrigDate, setHolOrigDate] = useState("");
  const [holRevDate, setHolRevDate] = useState("");
  const [holBinType, setHolBinType] = useState("");
  const [holReason, setHolReason] = useState("");
  const [holConfirmed, setHolConfirmed] = useState(false);

  const activeCount = users.filter((u) => u.isActive).length;
  const openReports = reports.filter((r) => !r.resolvedAt).length;
  const recentFailures = syncRuns.filter((s) => s.status !== "ok").length;

  function startEdit(u: AdminUserRow) {
    setEditingUser(u.id);
    setEditSlug(u.councilSlug ?? "");
    setEditUprn(u.uprn ?? "");
    setEditWeekday(
      u.expectedWeekday !== null ? String(u.expectedWeekday) : ""
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-6 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Bin Day Admin</h1>
          <p className="text-sm text-muted-foreground">
            Manage users, Boston recurrence cycles, holiday overrides, and sync
            health.
          </p>
        </div>
        <form action={logoutAdminAction}>
          <Button variant="outline" type="submit">
            Sign Out
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Card className="col-span-2 md:col-span-1">
          <CardHeader>
            <CardDescription>SMS Credits Left</CardDescription>
            <CardTitle
              className={`text-2xl tabular-nums ${
                smsCredits.isLow ? "text-rose-400" : ""
              }`}
            >
              {smsCredits.left ?? "Unknown"}
            </CardTitle>
            <CardDescription>
              {smsCredits.left === null
                ? "Could not read the balance from VoodooSMS."
                : smsCredits.days === null
                  ? "Not enough texts yet to say how long they will last."
                  : `Enough for about ${smsCredits.days} days of reminders.`}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card className="col-span-2 md:col-span-1">
          <CardHeader>
            <CardDescription>Sign-up Codes (24 hours)</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {signUpCodes.lastDay}
              <span className="text-base font-normal text-muted-foreground">
                {" "}
                of {signUpCodes.maxPerDay}
              </span>
            </CardTitle>
            <CardDescription className="tabular-nums">
              Last hour: {signUpCodes.lastHour} of {signUpCodes.maxPerHour}
            </CardDescription>
            <CardDescription className="tabular-nums">
              Blocked as bots (24 hours): {signUpCodes.botBlocks}
            </CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Users</CardDescription>
            <CardTitle className="text-2xl">{users.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Users</CardDescription>
            <CardTitle className="text-2xl text-emerald-400">
              {activeCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open Inaccuracy Reports</CardDescription>
            <CardTitle className="text-2xl text-amber-400">
              {openReports}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Recent Sync Issues</CardDescription>
            <CardTitle className="text-2xl text-rose-400">
              {recentFailures}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <AdminVisitSources sources={sources} recentVisits={recentVisits} />

      <Card>
        <CardHeader>
          <CardTitle>Users ({users.length})</CardTitle>
          <CardDescription>
            Phone numbers are masked. Activate users or assign council slug /
            UPRN.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">Mobile</th>
                <th className="py-2 pr-3">Outcode</th>
                <th className="py-2 pr-3">Council</th>
                <th className="min-w-32 py-2 pr-3">Found us via</th>
                <th className="py-2 pr-3">UPRN</th>
                <th className="py-2 pr-3">Next Due</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b last:border-none">
                  <td className="py-2 pr-3 font-mono">{u.id}</td>
                  <td className="py-2 pr-3">
                    <span className="font-mono">{u.maskedPhone}</span>
                    {u.missedInARow ? (
                      <span className="block min-w-32 text-xs text-rose-400">
                        Number may be wrong: last {u.missedInARow} not delivered
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">{u.outcode}</td>
                  <td className="py-2 pr-3">
                    {editingUser === u.id ? (
                      <Input
                        value={editSlug}
                        onChange={(e) => setEditSlug(e.target.value)}
                        className="h-8 w-36"
                        placeholder="boston"
                      />
                    ) : (
                      u.councilSlug || "unset"
                    )}
                  </td>
                  <td className="py-2 pr-3 text-xs">
                    {u.signupSource ? sourceLabel(u.signupSource) : "-"}
                    {isHeardFrom(u.heardFrom) ? (
                      <span className="block text-muted-foreground">
                        Said: {HEARD_FROM_OPTIONS[u.heardFrom]}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs">
                    {editingUser === u.id ? (
                      <Input
                        value={editUprn}
                        onChange={(e) => setEditUprn(e.target.value)}
                        className="h-8 w-32"
                        placeholder="UPRN"
                      />
                    ) : (
                      u.uprn || "-"
                    )}
                  </td>
                  <td className="py-2 pr-3 text-xs">{u.nextDue || "-"}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        u.isActive
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-zinc-500/20 text-zinc-400"
                      }`}
                    >
                      {u.isActive ? "Active" : "Paused/Pending"}
                    </span>
                  </td>
                  <td className="flex flex-wrap gap-2 py-2">
                    <Button
                      size="sm"
                      variant={u.isActive ? "secondary" : "default"}
                      disabled={isPending}
                      onClick={() =>
                        startTransition(() =>
                          toggleUserActiveAction({
                            userId: u.id,
                            isActive: !u.isActive,
                          })
                        )
                      }
                    >
                      {u.isActive ? "Pause" : "Activate"}
                    </Button>
                    {editingUser === u.id ? (
                      <>
                        <Input
                          value={editWeekday}
                          onChange={(e) => setEditWeekday(e.target.value)}
                          className="h-8 w-16"
                          placeholder="0-6"
                          title="Expected weekday (0=Sun..6=Sat)"
                        />
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await updateUserConfigAction({
                                userId: u.id,
                                councilSlug: editSlug || null,
                                uprn: editUprn || null,
                                expectedWeekday: editWeekday
                                  ? Number(editWeekday)
                                  : null,
                              });
                              setEditingUser(null);
                            })
                          }
                        >
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingUser(null)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => startEdit(u)}
                      >
                        Edit
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recurrence Rules (Boston &amp; Manual Councils)</CardTitle>
            <CardDescription>
              Deterministic cycles replace brittle Cloudflare-blocked scraping.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  await createRecurrenceRuleAction({
                    addressKey: ruleAddrKey,
                    councilSlug: ruleCouncil,
                    binType: ruleBinType,
                    anchorDate: ruleAnchorDate,
                    intervalDays: ruleIntervalDays,
                    notes: ruleNotes,
                  });
                  setRuleAnchorDate("");
                  setRuleNotes("");
                });
              }}
            >
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Address Key (pick or paste)</Label>
                <Input
                  value={ruleAddrKey}
                  onChange={(e) => setRuleAddrKey(e.target.value)}
                  placeholder="boston:sw1a1aa:1"
                  required
                />
                {users.some((u) => u.addressKey) ? (
                  <select
                    className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    value=""
                    onChange={(e) => {
                      const picked = users.find(
                        (u) => u.addressKey === e.target.value
                      );
                      if (picked?.addressKey) {
                        setRuleAddrKey(picked.addressKey);
                        if (picked.councilSlug) {
                          setRuleCouncil(picked.councilSlug);
                        }
                      }
                    }}
                  >
                    <option value="">Autofill from existing user...</option>
                    {users
                      .filter((u) => u.addressKey)
                      .map((u) => (
                        <option key={u.id} value={u.addressKey!}>
                          User #{u.id} ({u.councilSlug || "pending"} -{" "}
                          {u.outcode})
                        </option>
                      ))}
                  </select>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Council Slug</Label>
                <Input
                  value={ruleCouncil}
                  onChange={(e) => setRuleCouncil(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Bin Type</Label>
                <Input
                  value={ruleBinType}
                  onChange={(e) => setRuleBinType(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Anchor Date</Label>
                <Input
                  type="date"
                  value={ruleAnchorDate}
                  onChange={(e) => setRuleAnchorDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Interval (Days)</Label>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  value={ruleIntervalDays}
                  onChange={(e) => setRuleIntervalDays(Number(e.target.value))}
                  required
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Notes</Label>
                <Input
                  value={ruleNotes}
                  onChange={(e) => setRuleNotes(e.target.value)}
                  placeholder="Optional note"
                />
              </div>
              <Button type="submit" disabled={isPending} className="sm:col-span-2">
                Add Recurrence Rule
              </Button>
            </form>

            <div className="space-y-2 border-t pt-3">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium">
                      {r.councilSlug} &middot; {r.binType} (every {r.intervalDays}d
                      from {r.anchorDate})
                    </p>
                    <p className="font-mono text-muted-foreground">
                      {r.addressKey}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(() =>
                        toggleRecurrenceRuleAction({
                          ruleId: r.id,
                          isActive: !r.isActive,
                        })
                      )
                    }
                  >
                    {r.isActive ? "Disable" : "Enable"}
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bank Holiday Overrides</CardTitle>
            <CardDescription>
              Adjust dates for Christmas, New Year, or bank holiday weeks.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  await createHolidayOverrideAction({
                    councilSlug: holCouncil,
                    originalDate: holOrigDate,
                    revisedDate: holRevDate,
                    binType: holBinType,
                    reason: holReason,
                    isConfirmed: holConfirmed,
                  });
                  setHolOrigDate("");
                  setHolRevDate("");
                  setHolBinType("");
                  setHolReason("");
                  setHolConfirmed(false);
                });
              }}
            >
              <div className="space-y-1">
                <Label className="text-xs">Council Slug</Label>
                <Input
                  value={holCouncil}
                  onChange={(e) => setHolCouncil(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Bin Type (blank = all)</Label>
                <Input
                  value={holBinType}
                  onChange={(e) => setHolBinType(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Original Date</Label>
                <Input
                  type="date"
                  value={holOrigDate}
                  onChange={(e) => setHolOrigDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Revised Date</Label>
                <Input
                  type="date"
                  value={holRevDate}
                  onChange={(e) => setHolRevDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Reason</Label>
                <Input
                  value={holReason}
                  onChange={(e) => setHolReason(e.target.value)}
                  placeholder="Christmas Day shift"
                />
              </div>
              <label className="flex min-h-11 items-center gap-2.5 text-xs sm:col-span-2">
                <input
                  type="checkbox"
                  checked={holConfirmed}
                  onChange={(e) => setHolConfirmed(e.target.checked)}
                  className="h-5 w-5 shrink-0"
                />
                I checked this exact date on the council&apos;s address checker.
                Leave it off for a date range: the text will say the date may
                change.
              </label>
              <Button type="submit" disabled={isPending} className="sm:col-span-2">
                Save Holiday Override
              </Button>
            </form>

            <div className="space-y-2 border-t pt-3">
              {overrides.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium">
                      {o.councilSlug}: {o.originalDate} &rarr; {o.revisedDate}
                    </p>
                    <p className="text-muted-foreground">
                      {o.binType || "All bins"}
                      {o.reason ? ` (${o.reason})` : ""}
                      {o.isConfirmed ? "" : " · Not confirmed"}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(() =>
                        deleteHolidayOverrideAction({ overrideId: o.id })
                      )
                    }
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Feedback Reports</CardTitle>
            <CardDescription>
              User inaccuracy reports from binday.org/r/[token].
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {reports.length === 0 ? (
              <p className="text-sm text-muted-foreground">No reports yet.</p>
            ) : (
              reports.map((rep) => (
                <div
                  key={rep.id}
                  className="flex items-start justify-between gap-3 rounded border p-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-medium">
                      {rep.councilSlug || "unknown"} &middot; {rep.category} (
                      {rep.collectionDate || "n/a"})
                    </p>
                    {rep.note ? (
                      <p className="text-muted-foreground">{rep.note}</p>
                    ) : null}
                    {rep.githubIssueUrl ? (
                      <a
                        href={rep.githubIssueUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline underline-offset-4"
                      >
                        GitHub Issue
                      </a>
                    ) : null}
                  </div>
                  {rep.resolvedAt ? (
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-400">
                      Resolved
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(() =>
                          resolveFeedbackReportAction({ reportId: rep.id })
                        )
                      }
                    >
                      Resolve
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Sync Runs</CardTitle>
            <CardDescription>Latest 25 schedule sync attempts.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {syncRuns.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sync runs yet.</p>
            ) : (
              syncRuns.map((run) => (
                <div
                  key={run.id}
                  className="flex items-start justify-between gap-2 rounded border px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium">
                      {run.councilSlug} ({run.provider})
                    </p>
                    {run.error ? (
                      <p className="text-rose-400">{run.error}</p>
                    ) : null}
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 ${
                      run.status === "ok"
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-rose-500/15 text-rose-400"
                    }`}
                  >
                    {run.status}
                    {run.durationMs !== null ? ` (${run.durationMs}ms)` : ""}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent SMS Reminders</CardTitle>
            <CardDescription>
              Latest 30 reminders. &quot;Sent&quot; becomes &quot;delivered&quot; after
              the check each morning.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {notifications.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No reminder logs yet.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="flex items-start justify-between gap-2 rounded border px-3 py-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium">
                      #{n.userId} · {n.councilSlug ?? "unknown"} ·{" "}
                      {n.collectionDate}
                    </p>
                    <p className="text-muted-foreground">
                      {n.mode} · {n.segments} seg
                      {n.segments === 1 ? "" : "s"}
                      {n.binCount !== null
                        ? ` · ${n.binCount} bin${n.binCount === 1 ? "" : "s"}`
                        : ""}{" "}
                      · {n.sentAt.slice(0, 16).replace("T", " ")} UTC
                    </p>
                    {n.error ? (
                      <p className="text-rose-400">{n.error}</p>
                    ) : null}
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 ${
                      TONE_CLASSES[deliveryLabel(n.status, n.deliveryStatus).tone]
                    }`}
                  >
                    {deliveryLabel(n.status, n.deliveryStatus).label}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming Cached Collections</CardTitle>
            <CardDescription>
              Next 80 cached collection dates from today (UK date).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {upcomingCollections.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No upcoming collections cached.
              </p>
            ) : (
              upcomingCollections.map((col) => (
                <div
                  key={col.id}
                  className="flex items-start justify-between gap-2 rounded border px-3 py-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium">
                      {col.collectionDate} · {col.councilSlug}
                    </p>
                    <p className="text-muted-foreground">
                      {col.binTypes.join(", ")}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                    {col.source}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Errors</CardTitle>
          <CardDescription>
            Latest 25, with personal details removed. Kept for 30 days.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {appErrors.length === 0 ? (
            <p className="text-sm text-muted-foreground">No errors saved.</p>
          ) : (
            appErrors.map((e) => (
              <div key={e.id} className="rounded border px-3 py-2 text-xs">
                <p className="font-medium">
                  {e.message}
                  {e.userId !== null ? ` · #${e.userId}` : ""}
                </p>
                <p className="text-muted-foreground">
                  {e.createdAt.slice(0, 16).replace("T", " ")} UTC
                </p>
                {e.detail ? (
                  <p className="break-words text-rose-400">{e.detail}</p>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </main>
  );
}
