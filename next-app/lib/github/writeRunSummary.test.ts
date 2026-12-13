import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildRunSummaryMarkdown, writeRunSummary, type RunSummaryInput } from "./writeRunSummary";

const input: RunSummaryInput = {
  todayStr: "2026-12-12",
  includeInactive: false,
  totalAddresses: 2,
  syncedAddressCount: 1,
  failureCount: 1,
  unresolvedActiveUsers: 0,
  councilResults: [
    { councilSlug: "camden", provider: "api", active: true, status: "ok", upcomingDates: 1, error: null },
    { councilSlug: "croydon", provider: "ukbcd", active: true, status: "anomaly", upcomingDates: 0, error: "drift a|b" },
  ],
  notices: [{ councilSlug: "bury", notice: "One-off Saturday collection" }],
  staleCouncils: [],
};

describe("writeRunSummary", () => {
  const originalEnv = process.env;
  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  it("builds a Markdown table with failures highlighted and pipes escaped", () => {
    const md = buildRunSummaryMarkdown(input);
    expect(md).toContain("❌ Schedule sync: 2026-12-12");
    expect(md).toContain("| croydon | ukbcd | yes | **anomaly** | 0 | drift a\\|b |");
    expect(md).toContain("- **bury**: One-off Saturday collection");
  });

  it("writes the job summary and annotations inside GitHub Actions", async () => {
    const dir = mkdtempSync(join(tmpdir(), "summary-"));
    const summaryPath = join(dir, "summary.md");
    process.env = { ...originalEnv, GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: summaryPath };
    const log = jest.spyOn(console, "log").mockImplementation(() => {});

    await writeRunSummary(input);

    expect(readFileSync(summaryPath, "utf8")).toContain("Synced **1/2** addresses");
    const lines = log.mock.calls.map((c) => c[0]);
    expect(lines).toContain("::error title=Sync anomaly: croydon::drift a|b");
    expect(lines).toContain("::warning title=One-off date change: bury::One-off Saturday collection");
  });

  it("does nothing outside GitHub Actions", async () => {
    process.env = { ...originalEnv };
    delete process.env.GITHUB_ACTIONS;
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    await writeRunSummary(input);
    expect(log).not.toHaveBeenCalled();
  });
});
