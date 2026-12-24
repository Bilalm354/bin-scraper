import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { CouncilEntry } from "../councils/resolveCouncil";
import {
  mergeSameDayCollections,
  type NormalizedCollection,
} from "./types";

const execFileAsync = promisify(execFile);

export type PythonRunner = (
  cmd: string,
  args: string[],
  options: { timeout: number }
) => Promise<{ stdout: string; stderr: string }>;

function resolveWorkerScriptPath(): string {
  const candidates = [
    path.resolve(process.cwd(), "workers/uk_bin_worker.py"),
    path.resolve(process.cwd(), "../workers/uk_bin_worker.py"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[1];
}

export async function fetchViaUkBinCollection(
  {
    council,
    postcode,
    houseNumber,
    uprn,
    fromDate = new Date().toISOString().slice(0, 10),
  }: {
    council: CouncilEntry;
    postcode: string;
    houseNumber: string;
    uprn?: string | null;
    fromDate?: string;
  },
  runner: PythonRunner = async (cmd, args, options) => {
    const res = await execFileAsync(cmd, args, options);
    return { stdout: res.stdout, stderr: res.stderr };
  }
): Promise<NormalizedCollection[]> {
  if (
    council.councilSlug === "boston" ||
    council.ukbcdModule === "BostonBoroughCouncil" ||
    council.councilSlug === "rochdale" ||
    council.ukbcdModule === "RochdaleCouncil" ||
    !council.ukbcdModule
  ) {
    throw new Error(
      `UKBinCollectionData scraping is disabled for council "${council.councilSlug}"`
    );
  }

  const cleanUprn = uprn?.trim() || "";
  if (council.requiresUprn && !cleanUprn) {
    throw new Error(`UPRN is required for council "${council.councilSlug}"`);
  }

  const targetUrl = council.urlTemplate
    ? council.urlTemplate.replace("{uprn}", encodeURIComponent(cleanUprn))
    : council.defaultUrl;

  const workerPath = resolveWorkerScriptPath();
  const args = [
    workerPath,
    "--module",
    council.ukbcdModule,
    "--url",
    targetUrl,
    "--from-date",
    fromDate,
  ];

  if (postcode) {
    args.push("--postcode", postcode);
  }
  if (houseNumber) {
    args.push("--number", houseNumber);
  }
  if (cleanUprn) {
    args.push("--uprn", cleanUprn);
  }
  if (council.skipGetUrl) {
    args.push("--skip-get-url");
  }

  const remoteWebDriver = process.env.SELENIUM_REMOTE_URL?.trim();
  if (council.requiresWebDriver) {
    if (remoteWebDriver) {
      args.push("--webdriver-url", remoteWebDriver);
    } else {
      args.push("--local-browser");
    }
  }

  const pythonBin = process.env.PYTHON_BIN?.trim() || "python3";

  let stdout = "";
  try {
    const res = await runner(pythonBin, args, { timeout: 90_000 });
    stdout = res.stdout;
  } catch (error) {
    // Non-zero exit from worker still puts structured JSON on stdout
    if (
      error &&
      typeof error === "object" &&
      "stdout" in error &&
      typeof (error as { stdout?: unknown }).stdout === "string"
    ) {
      stdout = (error as { stdout: string }).stdout;
    } else {
      throw error;
    }
  }

  let parsed: {
    ok?: boolean;
    error?: string;
    collections?: Array<{ collectionDate: string; binTypes: string[] }>;
  };

  try {
    parsed = JSON.parse(stdout.trim());
  } catch {
    throw new Error(
      `Invalid JSON output from uk_bin_worker for "${council.councilSlug}"`
    );
  }

  if (!parsed.ok) {
    throw new Error(
      parsed.error ||
        `uk_bin_worker failed for council "${council.councilSlug}"`
    );
  }

  const items: Array<{ collectionDate: string; binType: string }> = [];
  for (const col of parsed.collections ?? []) {
    for (const binType of col.binTypes ?? []) {
      items.push({ collectionDate: col.collectionDate, binType });
    }
  }

  const merged = mergeSameDayCollections(items, "ukbcd");
  if (merged.length === 0) {
    throw new Error(
      `No upcoming collections returned for council "${council.councilSlug}"`
    );
  }
  return merged;
}
