import { normalizeUkPostcode, stripInvisibleChars } from "../normalize";
import { fetchMoleValleyProperties } from "./moleValleyFeed";

export interface CouncilAddressCandidate {
  uprn: string;
  address: string;
  houseNumber: string;
  street: string;
  city: string;
  postcode: string;
}

export const FREE_ADDRESS_ADAPTER_SLUGS = [
  "braintree",
  "city-of-bristol",
  "leicester",
  "mole-valley",
  "north-lincolnshire",
  "north-northamptonshire",
  "pembrokeshire",
  "south-oxfordshire",
] as const;

export type FreeAddressAdapterSlug =
  (typeof FREE_ADDRESS_ADAPTER_SLUGS)[number];

/**
 * Councils whose achieveservice.com address lookup portals return CloudFront
 * 403 from Vercel (lhr1) and GitHub Actions IPs, so sign-up skips calling them
 * and falls back to manual address/UPRN or calendar entry.
 */
export const BLOCKED_ADDRESS_ADAPTER_SLUGS = [
  "rochdale",
  "west-suffolk",
] as const;

export type BlockedAddressAdapterSlug =
  (typeof BLOCKED_ADDRESS_ADAPTER_SLUGS)[number];

const SUPPORTED_SET = new Set<string>(FREE_ADDRESS_ADAPTER_SLUGS);
const BLOCKED_SET = new Set<string>(BLOCKED_ADDRESS_ADAPTER_SLUGS);

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

const VALID_UPRN_REGEX = /^\d{6,14}$/;
const REQUEST_TIMEOUT_MS = 8000;

export function hasFreeCouncilAddressAdapter(
  councilSlug: string | null | undefined
): councilSlug is FreeAddressAdapterSlug {
  if (!councilSlug) return false;
  return SUPPORTED_SET.has(councilSlug.trim().toLowerCase());
}

export function isBlockedCouncilAddressAdapter(
  councilSlug: string | null | undefined
): councilSlug is BlockedAddressAdapterSlug {
  if (!councilSlug) return false;
  return BLOCKED_SET.has(councilSlug.trim().toLowerCase());
}

function getTimeoutSignal(): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  }
  return undefined;
}

function collapseSpaces(value: string | null | undefined): string {
  if (!value) return "";
  return stripInvisibleChars(value).replace(/\s+/g, " ").trim();
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCharCode(code) : "";
    });
}

function splitStreetPrefix(line: string): { houseNumber: string; street: string } {
  const clean = collapseSpaces(line);
  if (!clean) return { houseNumber: "", street: "" };

  const numMatch =
    /^(\d+[A-Za-z]?(?:\s*(?:-|&|\/)\s*\d+[A-Za-z]?)?)\s+(.+)$/.exec(clean);
  if (numMatch) {
    return {
      houseNumber: numMatch[1].trim(),
      street: numMatch[2].trim(),
    };
  }

  return { houseNumber: clean, street: "" };
}

function dedupeAndSortCandidates(
  candidates: CouncilAddressCandidate[]
): CouncilAddressCandidate[] {
  const seen = new Set<string>();
  const unique: CouncilAddressCandidate[] = [];

  for (const item of candidates) {
    const uprn = item.uprn.trim();
    const address = collapseSpaces(item.address);
    if (!VALID_UPRN_REGEX.test(uprn) || !address || seen.has(uprn)) {
      continue;
    }
    seen.add(uprn);
    unique.push({
      uprn,
      address,
      houseNumber: collapseSpaces(item.houseNumber),
      street: collapseSpaces(item.street),
      city: collapseSpaces(item.city),
      postcode: collapseSpaces(item.postcode),
    });
  }

  unique.sort((a, b) =>
    a.address.localeCompare(b.address, "en-GB", {
      numeric: true,
      sensitivity: "base",
    })
  );

  return unique;
}

interface BristolLlpgItem {
  GAZ_ID?: string | null;
  UPRN?: string | null;
  propertyName?: string | null;
  propertyNumber?: string | null;
  postcode?: string | null;
  addressFull?: string | null;
}

function parseBristolAddressFields(
  row: BristolLlpgItem,
  normalizedPostcode: string
): { houseNumber: string; street: string; city: string } {
  const effectivePostcode = (
    collapseSpaces(row.postcode) || normalizedPostcode
  ).toUpperCase();

  const explicitHouse = [row.propertyName, row.propertyNumber]
    .map((p) => collapseSpaces(p))
    .filter(Boolean)
    .join(", ");

  const raw = stripInvisibleChars(row.addressFull ?? "");
  const doubleSpaceSegments = raw
    .split(/\s{2,}/)
    .map((s) => collapseSpaces(s))
    .filter(Boolean);

  if (doubleSpaceSegments.length > 1) {
    const filtered = doubleSpaceSegments.filter(
      (s) => s.toUpperCase() !== effectivePostcode
    );
    let city = "";
    if (filtered.length >= 2 && /^bristol$/i.test(filtered[filtered.length - 1])) {
      city = filtered.pop() ?? "";
    }

    if (filtered.length >= 1) {
      const streetPart = filtered.pop() ?? "";
      const { houseNumber: leadNum, street } = splitStreetPrefix(streetPart);
      const houseParts = [...filtered];
      if (street && leadNum) {
        houseParts.push(leadNum);
      } else if (!street && streetPart) {
        houseParts.push(streetPart);
      }
      return {
        houseNumber: explicitHouse || houseParts.join(", "),
        street: street || (houseParts.length === 0 ? streetPart : ""),
        city: city || "Bristol",
      };
    }
  }

  let remainder = collapseSpaces(row.addressFull);
  if (remainder.toUpperCase().endsWith(effectivePostcode)) {
    remainder = remainder
      .slice(0, remainder.length - effectivePostcode.length)
      .trim();
  }
  let city = "Bristol";
  if (/\s+bristol$/i.test(remainder)) {
    city = remainder.slice(-7);
    remainder = remainder.slice(0, -7).trim();
  }

  if (explicitHouse && remainder.toUpperCase().startsWith(explicitHouse.toUpperCase())) {
    const street = remainder.slice(explicitHouse.length).replace(/^,\s*/, "").trim();
    return { houseNumber: explicitHouse, street, city };
  }

  const split = splitStreetPrefix(remainder);
  return {
    houseNumber: explicitHouse || split.houseNumber,
    street: split.street,
    city,
  };
}

async function fetchBristolAddresses(
  normalizedPostcode: string,
  fetchImpl: typeof fetch
): Promise<CouncilAddressCandidate[]> {
  const res = await fetchImpl(
    "https://bcprdapidyna002.azure-api.net/bcprdfundyna001-llpg/LLPGService",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Ocp-Apim-Subscription-Key": "47ffd667d69c4a858f92fc38dc24b150",
        Origin: "https://bristolcouncil.powerappsportals.com",
        Referer: "https://bristolcouncil.powerappsportals.com/",
        "User-Agent": BROWSER_USER_AGENT,
      },
      body: JSON.stringify({ postcode: normalizedPostcode }),
      signal: getTimeoutSignal(),
    }
  );

  if (!res.ok) {
    throw new Error(`Bristol LLPG lookup failed with HTTP ${res.status}`);
  }

  const json = (await res.json()) as { data?: BristolLlpgItem[] };
  const candidates: CouncilAddressCandidate[] = [];

  for (const row of json.data ?? []) {
    const rawUprn = (row.UPRN || row.GAZ_ID || "").trim().replace(/^UPRN/i, "");
    const address = collapseSpaces(row.addressFull);
    if (!rawUprn || !address) continue;
    const fields = parseBristolAddressFields(row, normalizedPostcode);
    candidates.push({
      uprn: rawUprn,
      address,
      houseNumber: fields.houseNumber,
      street: fields.street,
      city: fields.city,
      postcode: collapseSpaces(row.postcode) || normalizedPostcode,
    });
  }

  return dedupeAndSortCandidates(candidates);
}

interface NorthLincsItem {
  uprn?: string | null;
  name?: string | null;
  display?: string | null;
  flat?: string | null;
  house?: string | null;
  street?: string | null;
  town?: string | null;
  postcode?: string | null;
}

async function fetchNorthLincolnshireAddresses(
  normalizedPostcode: string,
  fetchImpl: typeof fetch
): Promise<CouncilAddressCandidate[]> {
  const url = `https://m.northlincs.gov.uk/findlocation/search?search_term=${encodeURIComponent(
    normalizedPostcode
  )}`;
  const res = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      Origin: "https://www.northlincs.gov.uk",
      Referer: "https://www.northlincs.gov.uk/",
      "User-Agent": BROWSER_USER_AGENT,
    },
    signal: getTimeoutSignal(),
  });

  if (!res.ok) {
    throw new Error(`North Lincolnshire lookup failed with HTTP ${res.status}`);
  }

  const json = (await res.json()) as { Results?: NorthLincsItem[] };
  const candidates: CouncilAddressCandidate[] = [];

  for (const row of json.Results ?? []) {
    const uprn = collapseSpaces(row.uprn || row.name);
    const address = collapseSpaces(row.display);
    if (!uprn || !address) continue;
    const houseNumber = [row.flat, row.house]
      .map((v) => collapseSpaces(v))
      .filter(Boolean)
      .join(", ");
    candidates.push({
      uprn,
      address,
      houseNumber,
      street: collapseSpaces(row.street),
      city: collapseSpaces(row.town),
      postcode: collapseSpaces(row.postcode) || normalizedPostcode,
    });
  }

  return dedupeAndSortCandidates(candidates);
}

interface NorthNorthantsItem {
  UPRN?: string | null;
  Address?: string | null;
  HouseName?: string | null;
  AdditionalHouseName?: string | null;
  Street?: string | null;
  Town?: string | null;
  Postcode?: string | null;
}

async function fetchNorthNorthamptonshireAddresses(
  normalizedPostcode: string,
  fetchImpl: typeof fetch
): Promise<CouncilAddressCandidate[]> {
  const url = `https://cms.northnorthants.gov.uk/bin-collection-search/premiselist/${encodeURIComponent(
    normalizedPostcode
  )}`;
  const res = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": BROWSER_USER_AGENT,
      Origin: "https://www.northnorthants.gov.uk",
      Referer: "https://www.northnorthants.gov.uk/",
    },
    signal: getTimeoutSignal(),
  });

  if (!res.ok) {
    throw new Error(
      `North Northamptonshire lookup failed with HTTP ${res.status}`
    );
  }

  const json = (await res.json()) as { data?: NorthNorthantsItem[] };
  const candidates: CouncilAddressCandidate[] = [];

  for (const row of json.data ?? []) {
    const uprn = collapseSpaces(row.UPRN);
    const address = collapseSpaces(row.Address);
    if (!uprn || !address) continue;

    const street = collapseSpaces(row.Street);
    const firstSegment = collapseSpaces(address.split(",")[0]);
    let derivedHouse = "";
    if (
      street &&
      firstSegment.toUpperCase().endsWith(street.toUpperCase()) &&
      firstSegment.length > street.length
    ) {
      derivedHouse = collapseSpaces(
        firstSegment.slice(0, firstSegment.length - street.length)
      );
    }

    const fallbackHouse = [row.AdditionalHouseName, row.HouseName]
      .map((v) => collapseSpaces(v))
      .filter(Boolean)
      .join(", ");

    candidates.push({
      uprn,
      address,
      houseNumber: derivedHouse || fallbackHouse || firstSegment,
      street,
      city: collapseSpaces(row.Town),
      postcode: collapseSpaces(row.Postcode) || normalizedPostcode,
    });
  }

  return dedupeAndSortCandidates(candidates);
}

interface PembrokeshireSuggestion {
  value?: string | null;
  data?: string | null;
}

function parseCommaAddressParts(
  address: string,
  normalizedPostcode: string,
  stripCounty?: string
): { houseNumber: string; street: string; city: string } {
  const parts = address
    .split(",")
    .map((p) => collapseSpaces(p))
    .filter(Boolean);

  if (
    parts.length > 0 &&
    parts[parts.length - 1].toUpperCase() === normalizedPostcode
  ) {
    parts.pop();
  }
  if (
    stripCounty &&
    parts.length > 1 &&
    parts[parts.length - 1].toUpperCase() === stripCounty.toUpperCase()
  ) {
    parts.pop();
  }

  const city = parts.length > 1 ? (parts.pop() ?? "") : "";
  if (parts.length === 0) {
    return { houseNumber: "", street: "", city };
  }
  if (parts.length === 1) {
    const split = splitStreetPrefix(parts[0]);
    return {
      houseNumber: split.houseNumber,
      street: split.street,
      city,
    };
  }

  const lastPremise = parts[parts.length - 1];
  const leading = parts.slice(0, -1);
  const splitLast = splitStreetPrefix(lastPremise);

  if (splitLast.street) {
    return {
      houseNumber: [...leading, splitLast.houseNumber].join(", "),
      street: splitLast.street,
      city,
    };
  }

  return {
    houseNumber: leading.join(", "),
    street: lastPremise,
    city,
  };
}

async function fetchPembrokeshireAddresses(
  normalizedPostcode: string,
  fetchImpl: typeof fetch
): Promise<CouncilAddressCandidate[]> {
  const url = `https://nearest.pembrokeshire.gov.uk/searchaddresses?query=${encodeURIComponent(
    normalizedPostcode
  )}`;
  const res = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": BROWSER_USER_AGENT,
    },
    signal: getTimeoutSignal(),
  });

  if (!res.ok) {
    throw new Error(`Pembrokeshire lookup failed with HTTP ${res.status}`);
  }

  const json = (await res.json()) as { suggestions?: PembrokeshireSuggestion[] };
  const candidates: CouncilAddressCandidate[] = [];

  for (const item of json.suggestions ?? []) {
    const uprn = collapseSpaces(item.data);
    const address = collapseSpaces(item.value);
    if (!uprn || !address) continue;
    const parsed = parseCommaAddressParts(
      address,
      normalizedPostcode,
      "PEMBROKESHIRE"
    );
    candidates.push({
      uprn,
      address,
      houseNumber: parsed.houseNumber,
      street: parsed.street,
      city: parsed.city,
      postcode: normalizedPostcode,
    });
  }

  return dedupeAndSortCandidates(candidates);
}

async function fetchSouthOxfordshireAddresses(
  normalizedPostcode: string,
  fetchImpl: typeof fetch
): Promise<CouncilAddressCandidate[]> {
  const url = `https://data.southoxon.gov.uk/ccm/support/AddressSearch.jsp?searchfor=${encodeURIComponent(
    normalizedPostcode
  )}`;
  const res = await fetchImpl(url, {
    headers: {
      Accept: "text/html",
      "User-Agent": BROWSER_USER_AGENT,
    },
    signal: getTimeoutSignal(),
  });

  if (!res.ok) {
    throw new Error(`South Oxfordshire lookup failed with HTTP ${res.status}`);
  }

  const html = await res.text();
  const candidates: CouncilAddressCandidate[] = [];
  const linkRegex =
    /<a\s+[^>]*href=["'][^"']*UPRN=(\d{6,14})[^"']*["'][^>]*>([^<]+)<\/a>/gi;

  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) !== null) {
    const uprn = match[1].trim();
    const address = collapseSpaces(decodeHtmlEntities(match[2]));
    if (!uprn || !address) continue;
    const parsed = parseCommaAddressParts(address, normalizedPostcode);
    candidates.push({
      uprn,
      address,
      houseNumber: parsed.houseNumber,
      street: parsed.street,
      city: parsed.city,
      postcode: normalizedPostcode,
    });
  }

  return dedupeAndSortCandidates(candidates);
}

interface BiffaLeicesterUprnItem {
  UPRNID?: string | number | null;
  UPRNAddress?: string | null;
}

async function fetchLeicesterAddresses(
  normalizedPostcode: string,
  fetchImpl: typeof fetch
): Promise<CouncilAddressCandidate[]> {
  const res = await fetchImpl(
    "https://biffaleicester.co.uk/wp-admin/admin-ajax.php",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        Origin: "https://biffaleicester.co.uk",
        Referer: "https://biffaleicester.co.uk/services/waste-collection-days/",
        "User-Agent": BROWSER_USER_AGENT,
      },
      body: new URLSearchParams({
        action: "get_uprn_api",
        postcode: normalizedPostcode,
      }).toString(),
      signal: getTimeoutSignal(),
    }
  );

  if (!res.ok) {
    throw new Error(`Leicester lookup failed with HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    anyType?: BiffaLeicesterUprnItem[] | null;
  };
  const candidates: CouncilAddressCandidate[] = [];

  for (const row of json.anyType ?? []) {
    const rawUprn =
      row.UPRNID === null || row.UPRNID === undefined
        ? ""
        : String(row.UPRNID).trim();
    const address = collapseSpaces(row.UPRNAddress);
    if (!rawUprn || !address || address.startsWith("*")) {
      continue;
    }

    const parsed = parseCommaAddressParts(address, normalizedPostcode);
    candidates.push({
      uprn: rawUprn,
      address,
      houseNumber: parsed.houseNumber,
      street: parsed.street,
      city: "Leicester",
      postcode: normalizedPostcode,
    });
  }

  return dedupeAndSortCandidates(candidates);
}

async function fetchMoleValleyAddresses(
  normalizedPostcode: string
): Promise<CouncilAddressCandidate[]> {
  const properties = await fetchMoleValleyProperties(normalizedPostcode);
  // Shops and offices are listed too, without dates. Picking one would activate
  // a sign-up that every sync then fails on.
  const collected = properties.filter((p) => p.html.includes("Next collection"));
  return dedupeAndSortCandidates(
    collected.map(({ uprn, address }) => ({
      uprn,
      address,
      ...parseCommaAddressParts(address, normalizedPostcode),
      postcode: normalizedPostcode,
    }))
  );
}

const BRAINTREE_FORM_URL = "https://www.braintree.gov.uk/xfp/form/554";
const BRAINTREE_PAGE_ID = "5730";
const BRAINTREE_QUESTION = "qe15dda0155d237d1ea161004d1839e3369ed4831";

/**
 * The council's "Find your bin collection day" form. Sending the postcode
 * without an address makes it answer with the list of addresses to pick from,
 * and each option's value is the UPRN the dates are looked up with.
 */
async function fetchBraintreeAddresses(
  normalizedPostcode: string,
  fetchImpl: typeof fetch
): Promise<CouncilAddressCandidate[]> {
  const form = await fetchImpl(BRAINTREE_FORM_URL, {
    signal: getTimeoutSignal(),
  });
  if (!form.ok) {
    throw new Error(`Braintree form failed with HTTP ${form.status}`);
  }
  const tokenInput = /<input\b[^>]*\bname="__token"[^>]*>/i.exec(
    await form.text()
  )?.[0];
  const token = tokenInput && /\bvalue="([^"]+)"/i.exec(tokenInput)?.[1];
  if (!token) throw new Error("Braintree form has changed: no form token");

  const res = await fetchImpl(BRAINTREE_FORM_URL, {
    method: "POST",
    headers: {
      Cookie: form.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; "),
    },
    body: new URLSearchParams({
      __token: decodeHtmlEntities(token),
      page: BRAINTREE_PAGE_ID,
      locale: "en_GB",
      [`${BRAINTREE_QUESTION}_0_0`]: normalizedPostcode,
      next: "Next",
    }),
    signal: getTimeoutSignal(),
  });
  if (!res.ok) {
    throw new Error(`Braintree lookup failed with HTTP ${res.status}`);
  }

  const select = new RegExp(
    `<select\\b[^>]*\\bname="${BRAINTREE_QUESTION}_1_0"[^>]*>([\\s\\S]*?)</select>`,
    "i"
  ).exec(await res.text())?.[1];

  const candidates: CouncilAddressCandidate[] = [];
  for (const [, attributes, label] of (select ?? "").matchAll(
    /<option\b([^>]*)>([^<]*)/gi
  )) {
    const uprn = /\bvalue="(\d+)"/i.exec(attributes)?.[1] ?? "";
    // The first option is a "Select an address" placeholder.
    if (!/[1-9]/.test(uprn)) continue;
    const address = collapseSpaces(decodeHtmlEntities(label));
    candidates.push({
      uprn,
      address,
      ...parseCommaAddressParts(address, normalizedPostcode),
      postcode: normalizedPostcode,
    });
  }
  return dedupeAndSortCandidates(candidates);
}

export async function lookupCouncilAddresses(
  councilSlug: string,
  rawPostcode: string,
  fetchImpl: typeof fetch = fetch
): Promise<CouncilAddressCandidate[]> {
  const cleanSlug = councilSlug.trim().toLowerCase();
  if (!hasFreeCouncilAddressAdapter(cleanSlug)) {
    return [];
  }

  const normalizedPostcode = normalizeUkPostcode(rawPostcode);

  switch (cleanSlug) {
    case "braintree":
      return fetchBraintreeAddresses(normalizedPostcode, fetchImpl);
    case "city-of-bristol":
      return fetchBristolAddresses(normalizedPostcode, fetchImpl);
    case "leicester":
      return fetchLeicesterAddresses(normalizedPostcode, fetchImpl);
    case "mole-valley":
      return fetchMoleValleyAddresses(normalizedPostcode);
    case "north-lincolnshire":
      return fetchNorthLincolnshireAddresses(normalizedPostcode, fetchImpl);
    case "north-northamptonshire":
      return fetchNorthNorthamptonshireAddresses(normalizedPostcode, fetchImpl);
    case "pembrokeshire":
      return fetchPembrokeshireAddresses(normalizedPostcode, fetchImpl);
    case "south-oxfordshire":
      return fetchSouthOxfordshireAddresses(normalizedPostcode, fetchImpl);
  }
}
