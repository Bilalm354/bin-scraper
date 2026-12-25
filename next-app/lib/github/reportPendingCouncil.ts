import {
  createOrUpdateIssue,
  type CreateOrUpdateIssueResult,
} from "./createOrUpdateIssue";

export type PendingReason = "not_covered" | "needs_uprn" | "needs_calendar";

const REASON_TEXT: Record<PendingReason, string> = {
  not_covered:
    "The council could not be matched to one we cover, so it needs adding (or the postcode lookup failed).",
  needs_uprn:
    "The council needs a UPRN and none was given, so the address needs matching.",
  needs_calendar:
    "The council runs on calendar rules and no collection date was given, so its rules need adding in `/admin`.",
};

/**
 * Opens (or comments on) one issue per council when a sign-up cannot be
 * activated. The repo is public: only the user ID and council name go in.
 */
export async function reportPendingCouncil(
  {
    userId,
    councilSlug,
    councilName,
    reason,
  }: {
    userId: number;
    councilSlug: string | null;
    councilName: string | null;
    reason: PendingReason;
  },
  createIssueFn: typeof createOrUpdateIssue = createOrUpdateIssue
): Promise<CreateOrUpdateIssueResult> {
  const name = councilName?.trim() || "Unknown council";
  const key =
    councilSlug ||
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  return createIssueFn({
    title: `Council needed: ${name}`,
    body: [
      `Someone signed up from **${name}** and is waiting for texts.`,
      "",
      `- **Council slug:** \`${councilSlug ?? "none"}\``,
      `- **User ID:** ${userId}`,
      `- **Why:** ${REASON_TEXT[reason]}`,
      "",
      "Get the bin dates working for this council, then activate the user in `/admin`.",
    ].join("\n"),
    commentBody: `Another sign-up is waiting for **${name}**: user ID ${userId}. ${REASON_TEXT[reason]}`,
    labels: ["council-request"],
    dedupKey: `council:${key}`,
  });
}
