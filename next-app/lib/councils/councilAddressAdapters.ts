import { normalizeUkPostcode, stripInvisibleChars } from "../normalize";

export interface CouncilAddressCandidate {
  uprn: string;
  address: string;
  houseNumber: string;
  street: string;
  city: string;
  postcode: string;
}

export const FREE_ADDRESS_ADAPTER_SLUGS = [
  "city-of-bristol",
  "leicester",
  "north-lincolnshire",
  "north-northamptonshire",
  "pembrokeshire",
  "rochdale",
  "south-oxfordshire",
  "west-suffolk",
] as const;

export type FreeAddressAdapterSlug =
  (typeof FREE_ADDRESS_ADAPTER_SLUGS)[number];

const SUPPORTED_SET = new Set<string>(FREE_ADDRESS_ADAPTER_SLUGS);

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

function extractSetCookies(headers: Headers | undefined): string {
  if (!headers) return "";
  const maybeGetSetCookie = (
    headers as Headers & { getSetCookie?: () => string[] }
  ).getSetCookie;
  if (typeof maybeGetSetCookie === "function") {
    const list = maybeGetSetCookie.call(headers);
    if (Array.isArray(list) && list.length > 0) {
      return list.map((c) => c.split(";")[0]?.trim()).filter(Boolean).join("; ");
    }
  }
  const single = headers.get?.("set-cookie");
  if (!single) return "";
  return single
    .split(/,(?=\s*[^;=,\s]+=[^;,]+)/)
    .map((c) => c.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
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

function parseAchieveXmlRows(xml: string): Array<Record<string, string>> {
  const rows: Array<Record<string, string>> = [];
  const rowRegex = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(xml)) !== null) {
    const cols: Record<string, string> = {};
    const cellRegex = /<result\s+column="([^"]+)"[^>]*>([\s\S]*?)<\/result>/gi;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
      cols[cellMatch[1]] = decodeHtmlEntities(cellMatch[2]).trim();
    }
    if (Object.keys(cols).length > 0) {
      rows.push(cols);
    }
  }

  return rows;
}

async function fetchAchieveServiceAddresses({
  host,
  serviceUri,
  lookupId,
  formValues,
  normalizedPostcode,
  fetchImpl,
}: {
  host: string;
  serviceUri: string;
  lookupId: string;
  formValues: Record<string, unknown>;
  normalizedPostcode: string;
  fetchImpl: typeof fetch;
}): Promise<CouncilAddressCandidate[]> {
  const authUrl = `https://${host}/authapi/isauthenticated?uri=${encodeURIComponent(
    serviceUri
  )}&hostname=${host}&withCredentials=true`;

  const authRes = await fetchImpl(authUrl, {
    headers: {
      Accept: "application/json",
      "User-Agent": BROWSER_USER_AGENT,
    },
    signal: getTimeoutSignal(),
  });

  if (!authRes.ok) {
    throw new Error(`AchieveService auth failed with HTTP ${authRes.status}`);
  }

  const cookieHeader = extractSetCookies(authRes.headers);
  const authJson = (await authRes.json()) as { "auth-session"?: string };
  const sid = authJson["auth-session"]?.trim();
  if (!sid) {
    throw new Error("AchieveService auth response missing auth-session");
  }

  const runUrl = `https://${host}/apibroker/runLookup?id=${encodeURIComponent(
    lookupId
  )}&repeat_against=&noRetry=true&getOnlyTokens=undefined&log_id=&app_name=AF-Renderer::Self&_=${Date.now()}&sid=${encodeURIComponent(
    sid
  )}`;

  const runHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent": BROWSER_USER_AGENT,
    "X-Requested-With": "XMLHttpRequest",
    Referer: `https://${host}/fillform/?iframe_id=fillform-frame-1&db_id=`,
  };
  if (cookieHeader) {
    runHeaders.Cookie = cookieHeader;
  }

  const runRes = await fetchImpl(runUrl, {
    method: "POST",
    headers: runHeaders,
    body: JSON.stringify({ formValues }),
    signal: getTimeoutSignal(),
  });

  if (!runRes.ok) {
    throw new Error(`AchieveService lookup failed with HTTP ${runRes.status}`);
  }

  const runJson = (await runRes.json()) as {
    data?: string;
    integration?: {
      transformed?: {
        rows_data?: Record<string, Record<string, unknown>> | null;
      };
    };
  };

  let rows: Array<Record<string, string>> = [];
  if (typeof runJson.data === "string" && runJson.data.includes("<Row")) {
    rows = parseAchieveXmlRows(runJson.data);
  } else if (
    runJson.integration?.transformed?.rows_data &&
    typeof runJson.integration.transformed.rows_data === "object"
  ) {
    rows = Object.values(runJson.integration.transformed.rows_data).map(
      (entry) => {
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(entry)) {
          mapped[k] = v === null || v === undefined ? "" : String(v).trim();
        }
        return mapped;
      }
    );
  }

  const candidates: CouncilAddressCandidate[] = [];
  for (const cols of rows) {
    const uprn = collapseSpaces(cols.uprn || cols.name);
    const address = collapseSpaces(cols.display);
    if (!uprn || !address) continue;

    const houseNumber =
      [cols.flat, cols.house]
        .map((v) => collapseSpaces(v))
        .filter(Boolean)
        .join(", ") || collapseSpaces(cols.flatHouse);

    candidates.push({
      uprn,
      address,
      houseNumber,
      street: collapseSpaces(cols.street),
      city: collapseSpaces(cols.town),
      postcode: collapseSpaces(cols.postcode) || normalizedPostcode,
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
    case "city-of-bristol":
      return fetchBristolAddresses(normalizedPostcode, fetchImpl);
    case "leicester":
      return fetchLeicesterAddresses(normalizedPostcode, fetchImpl);
    case "north-lincolnshire":
      return fetchNorthLincolnshireAddresses(normalizedPostcode, fetchImpl);
    case "north-northamptonshire":
      return fetchNorthNorthamptonshireAddresses(normalizedPostcode, fetchImpl);
    case "pembrokeshire":
      return fetchPembrokeshireAddresses(normalizedPostcode, fetchImpl);
    case "south-oxfordshire":
      return fetchSouthOxfordshireAddresses(normalizedPostcode, fetchImpl);
    case "west-suffolk":
      return fetchAchieveServiceAddresses({
        host: "westsuffolk-self.achieveservice.com",
        serviceUri: "https://westsuffolk-self.achieveservice.com/",
        lookupId: "5e74ddff597c3",
        formValues: {
          "Section 1": {
            postcode: { value: normalizedPostcode },
            postcode_search: { value: normalizedPostcode },
          },
        },
        normalizedPostcode,
        fetchImpl,
      });
    case "rochdale":
      return fetchAchieveServiceAddresses({
        host: "rochdale-self.achieveservice.com",
        serviceUri:
          "https://rochdale-self.achieveservice.com/service/Bins___view_your_waste_collection_calendar",
        lookupId: "689de2aea6584",
        formValues: {
          "Location details": {
            postcode_search: { value: normalizedPostcode },
          },
        },
        normalizedPostcode,
        fetchImpl,
      });
  }
}
