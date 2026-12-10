import assert from "node:assert/strict";
import test from "node:test";
import {
  buildTriagePrompt,
  extractCouncilSlugs,
  extractGeminiText,
} from "./gemini-triage.mjs";

test("extractCouncilSlugs detects backticked and text council names", () => {
  const known = ["boston", "camden", "st-helens", "south-oxfordshire"];
  const slugs = extractCouncilSlugs(
    "Sync failure for St Helens and `south-oxfordshire` plus `boston`",
    known
  );
  assert.deepEqual(slugs.sort(), ["boston", "south-oxfordshire", "st-helens"]);
});

test("buildTriagePrompt includes anti-CAPTCHA & SMS safety constraints", () => {
  const prompt = buildTriagePrompt({
    issue: {
      title: "Sync failed for st-helens",
      labels: [{ name: "scraper-bug" }],
      body: "Timeout waiting for address lookup",
    },
    repoContext: "### workers/uk_bin_worker.py\n...",
  });
  assert.match(prompt, /NEVER suggest bypassing CAPTCHAs/i);
  assert.match(prompt, /NEVER suggest sending real\/live SMS/i);
  assert.match(prompt, /Sync failed for st-helens/);
});

test("extractGeminiText joins candidate parts or throws when empty", () => {
  const text = extractGeminiText({
    candidates: [
      {
        content: {
          parts: [{ text: "Root cause: " }, { text: "Selector changed." }],
        },
      },
    ],
  });
  assert.equal(text, "Root cause: Selector changed.");

  assert.throws(() => extractGeminiText({ candidates: [] }), /no candidate text/);
});
