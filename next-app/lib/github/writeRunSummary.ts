import { appendFile } from "node:fs/promises";

export interface RunSummaryInput {
  todayStr: string;
  includeInactive: boolean;
  totalAddresses: number;
  syncedAddressCount: number;
  failureCount: number;
  unresolvedActiveUsers: number;
  councilResults: Array<{
    councilSlug: string;
    provider: string;
    active: boolean;
    status: string;
    upcomingDates: number;
    error: string | null;
  }>;
  notices: Array<{ councilSlug: string; notice: string }>;
  staleCouncils: string[];
}

/** Workflow commands must not contain raw newlines or `%`. */
function escapeAnnotation(text: string): string {
  return text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

export function buildRunSummaryMarkdown(input: RunSummaryInput): string {
  const ok = input.failureCount === 0;
  const lines = [
    `## ${ok ? "✅" : "❌"} Schedule sync: ${input.todayStr}`,
    "",
    `Synced **${input.syncedAddressCount}/${input.totalAddresses}** addresses. ` +
      `Failures affecting active users: **${input.failureCount}**.` +
      (input.includeInactive ? " (Including inactive users.)" : ""),
    "",
    "| Council | Provider | Active | Status | Dates | Detail |",
    "|---|---|---|---|---|---|",
    ...input.councilResults.map(
      (r) =>
        `| ${r.councilSlug} | ${r.provider} | ${r.active ? "yes" : "no"} | ${
          r.status === "ok" ? "ok" : `**${r.status}**`
        } | ${r.upcomingDates} | ${(r.error ?? "").replace(/\|/g, "\\|")} |`
    ),
  ];

  if (input.notices.length > 0) {
    lines.push("", "### Accepted with a one-off weekday change", "");
    for (const n of input.notices) lines.push(`- **${n.councilSlug}**: ${n.notice}`);
  }
  if (input.staleCouncils.length > 0) {
    lines.push(
      "",
      `### No successful sync in 7 days`,
      "",
      input.staleCouncils.map((c) => `- ${c}`).join("\n")
    );
  }
  if (input.unresolvedActiveUsers > 0) {
    lines.push("", `Active users without a resolvable council: **${input.unresolvedActiveUsers}**`);
  }
  return lines.join("\n") + "\n";
}

/**
 * Surfaces the sync result on the GitHub Actions run page, so failures are
 * readable without opening logs and without any Discord configuration:
 * a Markdown job summary plus error/warning annotations.
 * No-op outside GitHub Actions.
 */
export async function writeRunSummary(input: RunSummaryInput): Promise<void> {
  if (process.env.GITHUB_ACTIONS !== "true") return;

  for (const r of input.councilResults) {
    if (r.status !== "ok" && r.active) {
      console.log(
        `::error title=${escapeAnnotation(`Sync ${r.status}: ${r.councilSlug}`)}::${escapeAnnotation(r.error ?? r.status)}`
      );
    }
  }
  for (const n of input.notices) {
    console.log(
      `::warning title=${escapeAnnotation(`One-off date change: ${n.councilSlug}`)}::${escapeAnnotation(n.notice)}`
    );
  }

  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    await appendFile(summaryPath, buildRunSummaryMarkdown(input));
  }
}
