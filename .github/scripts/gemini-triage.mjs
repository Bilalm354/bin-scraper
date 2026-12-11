import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const TRIAGE_MARKER = "<!-- gemini-triage -->";

const CONTEXT_FILES = [
  "next-app/lib/providers/fetchForAddress.ts",
  "next-app/lib/providers/camdenApiProvider.ts",
  "next-app/lib/providers/icsProvider.ts",
  "next-app/lib/providers/recurrenceProvider.ts",
  "next-app/lib/providers/ukBinCollectionProvider.ts",
  "next-app/lib/schedules/recurrenceEngine.ts",
  "next-app/lib/schedules/validateSchedule.ts",
  "workers/uk_bin_worker.py",
];

export function extractCouncilSlugs(text, knownSlugs = []) {
  if (!text) return [];
  const lower = text.toLowerCase();
  const knownSet = new Set(knownSlugs);
  const found = new Set();

  const backtickMatches = lower.matchAll(/`([a-z0-9-]+)`/g);
  for (const m of backtickMatches) {
    if (knownSet.size === 0 || knownSet.has(m[1])) {
      found.add(m[1]);
    }
  }

  for (const slug of knownSet) {
    const regex = new RegExp(`\\b${slug.replace(/-/g, "[- ]")}\\b`, "i");
    if (regex.test(lower)) {
      found.add(slug);
    }
    if (found.size >= 5) break;
  }

  return Array.from(found);
}

export function loadRepoContext(repoRoot, councilSlugs = []) {
  const sections = [];

  try {
    const registryPath = path.join(
      repoRoot,
      "next-app/lib/councils/ukCouncilsRegistry.json"
    );
    if (fs.existsSync(registryPath) && councilSlugs.length > 0) {
      const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
      const matched = registry.filter((c) =>
        councilSlugs.includes(c.councilSlug)
      );
      if (matched.length > 0) {
        sections.push(
          `### Matched Council Registry Entries\n\`\`\`json\n${JSON.stringify(matched, null, 2)}\n\`\`\``
        );
      }
    }
  } catch {
    // Non-fatal
  }

  let totalChars = 0;
  const MAX_TOTAL_CHARS = 26_000;
  const MAX_FILE_CHARS = 3_800;

  for (const relPath of CONTEXT_FILES) {
    if (totalChars >= MAX_TOTAL_CHARS) break;
    const absPath = path.join(repoRoot, relPath);
    if (!fs.existsSync(absPath)) continue;

    let content = fs.readFileSync(absPath, "utf8");
    if (content.length > MAX_FILE_CHARS) {
      content = `${content.slice(0, MAX_FILE_CHARS)}\n// ... (truncated)`;
    }
    totalChars += content.length;
    sections.push(`### ${relPath}\n\`\`\`\n${content}\n\`\`\``);
  }

  return sections.join("\n\n");
}

export function buildTriagePrompt({ issue, repoContext }) {
  const labels = (issue.labels || [])
    .map((l) => (typeof l === "string" ? l : l.name))
    .filter(Boolean)
    .join(", ");

  return [
    "You are a senior TypeScript/Python engineer investigating an automated issue on the `bin-scraper` (Bin Day) repository.",
    "",
    "Strict Rules:",
    "- NEVER suggest bypassing CAPTCHAs, Cloudflare Turnstile, or anti-bot checks. For bot-gated councils (like Boston), use the deterministic recurrence engine + holiday overrides or official API/ICS feeds.",
    "- NEVER suggest sending real/live SMS during debugging (keep SMS_MODE=dry-run or SMS_MODE=test with allowlist).",
    "- Keep your response concise, concrete, and strictly grounded in the repository files provided below.",
    "",
    "## GitHub Issue",
    `- Title: ${issue.title}`,
    `- Labels: ${labels || "none"}`,
    `- Body:\n${(issue.body || "").slice(0, 3000)}`,
    "",
    "## Repository Context",
    repoContext,
    "",
    "## Required Output Sections (Markdown)",
    "1. **Root Cause Hypothesis**",
    "2. **Files to Inspect / Modify**",
    "3. **Step-by-Step Fix Plan**",
    "4. **Verification Checklist**",
  ].join("\n");
}

export function extractGeminiText(apiResponse) {
  const parts = apiResponse?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    throw new Error("Gemini API returned no candidate text parts");
  }
  const text = parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("")
    .trim();
  if (!text) {
    throw new Error("Gemini API returned empty triage text");
  }
  return text;
}

async function main() {
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  const githubToken = process.env.GITHUB_TOKEN?.trim();
  const repo = process.env.GITHUB_REPOSITORY?.trim();
  const issueNumber = process.env.ISSUE_NUMBER?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

  if (!geminiApiKey) {
    console.log(
      "GEMINI_API_KEY is not configured; skipping automated AI issue triage."
    );
    return;
  }
  if (!githubToken || !repo || !issueNumber) {
    throw new Error(
      "GITHUB_TOKEN, GITHUB_REPOSITORY, and ISSUE_NUMBER are required."
    );
  }

  const ghHeaders = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${githubToken}`,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  const issueRes = await fetch(
    `https://api.github.com/repos/${repo}/issues/${issueNumber}`,
    { headers: ghHeaders }
  );
  if (!issueRes.ok) {
    throw new Error(`Failed fetching issue #${issueNumber}: ${issueRes.status}`);
  }
  const issue = await issueRes.json();

  const commentsRes = await fetch(
    `https://api.github.com/repos/${repo}/issues/${issueNumber}/comments?per_page=50`,
    { headers: ghHeaders }
  );
  if (commentsRes.ok) {
    const comments = await commentsRes.json();
    const alreadyTriaged =
      Array.isArray(comments) &&
      comments.some((c) => typeof c.body === "string" && c.body.includes(TRIAGE_MARKER));
    if (alreadyTriaged && process.env.FORCE_RETRIAGE !== "true") {
      console.log(`Issue #${issueNumber} already has a Gemini triage comment; skipping.`);
      return;
    }
  }

  const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
  let knownSlugs = [];
  try {
    const reg = JSON.parse(
      fs.readFileSync(
        path.join(repoRoot, "next-app/lib/councils/ukCouncilsRegistry.json"),
        "utf8"
      )
    );
    knownSlugs = reg.map((c) => c.councilSlug);
  } catch {
    knownSlugs = ["boston", "camden", "st-helens", "south-oxfordshire"];
  }

  const councilSlugs = extractCouncilSlugs(
    `${issue.title || ""}\n${issue.body || ""}`,
    knownSlugs
  );
  const repoContext = loadRepoContext(repoRoot, councilSlugs);
  const prompt = buildTriagePrompt({ issue, repoContext });

  const geminiRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiApiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 1400,
        },
      }),
    }
  );

  if (!geminiRes.ok) {
    const errText = await geminiRes.text().catch(() => "");
    throw new Error(
      `Gemini API error ${geminiRes.status}: ${errText.slice(0, 300)}`
    );
  }

  const geminiJson = await geminiRes.json();
  const analysis = extractGeminiText(geminiJson);

  const commentBody = [
    TRIAGE_MARKER,
    `### Automated Gemini AI Triage (\`${model}\`)`,
    "",
    analysis,
    "",
    "---",
    "_Automated read-only investigation. No files were modified and no SMS messages were sent._",
  ].join("\n");

  const postRes = await fetch(
    `https://api.github.com/repos/${repo}/issues/${issueNumber}/comments`,
    {
      method: "POST",
      headers: ghHeaders,
      body: JSON.stringify({ body: commentBody }),
    }
  );

  if (!postRes.ok) {
    throw new Error(`Failed posting triage comment: ${postRes.status}`);
  }

  console.log(`Posted Gemini triage comment to issue #${issueNumber}.`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
