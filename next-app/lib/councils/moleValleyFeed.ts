import https from "node:https";
import { rootCertificates } from "node:tls";

/**
 * Mole Valley's "Where I Live" feed: every property in a postcode with its
 * UPRN and next bin dates. Used by the address picker and the schedule sync, so
 * any address a person can pick is one the sync can find.
 *
 * We do not use the uk-bin-collection module: it reads only the first page of
 * 10 properties, so it cannot find most homes in a longer street.
 */
const FEED_BASE =
  "https://myproperty.molevalley.gov.uk/molevalley/api/live_addresses";
const PAGE_SIZE = 100;
const MAX_PAGES = 5;
const REQUEST_TIMEOUT_MS = 8000;

/**
 * The council's server does not send its intermediate certificate, so Node
 * cannot verify it. This is that public certificate (GlobalSign GCC R46 DV TLS
 * CA 2025, expires 23 June 2029), from
 * http://secure.globalsign.com/cacert/gsgccr46dvtlsca2025.crt
 * If the council changes issuer, requests fail with
 * UNABLE_TO_VERIFY_LEAF_SIGNATURE: replace it. Never turn verification off.
 */
const INTERMEDIATE_CERT = `-----BEGIN CERTIFICATE-----
MIIFfDCCA2SgAwIBAgIRAIRDWIEh21qyhJn/roBnC6QwDQYJKoZIhvcNAQELBQAw
RjELMAkGA1UEBhMCQkUxGTAXBgNVBAoTEEdsb2JhbFNpZ24gbnYtc2ExHDAaBgNV
BAMTE0dsb2JhbFNpZ24gUm9vdCBSNDYwHhcNMjUwOTE3MDI1NTQ0WhcNMjkwNjIz
MDAwMDAwWjBUMQswCQYDVQQGEwJCRTEZMBcGA1UEChMQR2xvYmFsU2lnbiBudi1z
YTEqMCgGA1UEAxMhR2xvYmFsU2lnbiBHQ0MgUjQ2IERWIFRMUyBDQSAyMDI1MIIB
IjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEApT+6pung92y3k3sp2FQMmKv2
OqcOBNr9uk8IJUf/EyIHKfYRcIdgRuUu5T2PxIsvGYCAHQ3uSG/p6E1a16aMu9LV
EG9DMXcW+rx6Why5IDOIOvRHjfPyQzAGurD4V/e71U4fW81n7pKIDtcWDFeSXoai
t1cemN088vJH/L4iCSeQQ1qWsmo9VV4F8jrwWJEjOSrLLYBGHvvuteMlXzpjX2A7
pKcjOooEYU78ygS2K0YOdyN7W2hIUvScVv5yG3sA/q4/tWXY1kyUC/Bb70IgL0/n
wAYMia+OgDo5RPb+U8RUsBN4QH9qxgM75nBiOlqh/aTrrMYfYrbWOR3vioZQDQID
AQABo4IBVTCCAVEwDgYDVR0PAQH/BAQDAgGGMBMGA1UdJQQMMAoGCCsGAQUFBwMB
MBIGA1UdEwEB/wQIMAYBAf8CAQAwHQYDVR0OBBYEFAhp6X+lq/TDYeXNjntH74sp
ZI3sMB8GA1UdIwQYMBaAFANcq3OBh6jMsKbVlOI2lkn/BZksMHsGCCsGAQUFBwEB
BG8wbTAuBggrBgEFBQcwAYYiaHR0cDovL29jc3AuZ2xvYmFsc2lnbi5jb20vcm9v
dHI0NjA7BggrBgEFBQcwAoYvaHR0cDovL3NlY3VyZS5nbG9iYWxzaWduLmNvbS9j
YWNlcnQvcm9vdHI0Ni5jcnQwNgYDVR0fBC8wLTAroCmgJ4YlaHR0cDovL2NybC5n
bG9iYWxzaWduLmNvbS9yb290cjQ2LmNybDAhBgNVHSAEGjAYMAgGBmeBDAECATAM
BgorBgEEAaAyCgEDMA0GCSqGSIb3DQEBCwUAA4ICAQAqoA/ThPjFFFZKSDkoKTKx
KA/K5/1469Z9wYkqd2P5btK/Hi+pUOpuJo39cHmXaNJrmVgYwTxo4n3VAB7DQWsm
OXYOz5wOGLl6Aj5eR8aJ0GXGz1zS2iXsWwFjakS2WfLC25HE2t6XI2pQgNG0HyEY
oS90ddxMW51dsm5fUDy9AMGitsgHFjzibI7UbHr4i3srXk08E4Br8N7Sz0YAxjhC
PANw4A8FaB9Q17CpGZI47CRLJSr4kzxk7sIB39FoqPYd5gtfL6NugWt/x2oRQ1xM
NVa5QQDWRbiVxYoWkBmXwAWLYir/eRiEB195/CbzTDCEtqQBaId9jTFONPjkm0TZ
ryomaCABk93+GUYgeZzb/ovJ4QS6wxXTzq+ZDxHCTPF+dksaqD/CW6jmCJvEZqPy
NhgQ96lPYc7ejqY9yET/4CtYMNPupjVbfepeLzE3n/wnTLKlR3n9V0dIhCjcrlJl
m7WCAJy9nxkx0xmfUFzhFweDOCDsxfsdJ8GnOcFD2b0hyEIDnC+OSVF2G8MCwfn9
0yfY/6Vg8dmStmLCpfmlndG9aFhxQkuXTBn/5Ojy/mJaT2mt8Idr2m3pxVSpGL1h
qfCsCW+4rC3XQhQlmfaBc0205o3G8jVadKn/1yNrraM/BOBGESALCWJZTca/Z3+z
zTYbjxDvBHjVJOwXrqfjyQ==
-----END CERTIFICATE-----`;

export interface MoleValleyProperty {
  uprn: string;
  address: string;
  html: string;
}

export type FeedGet = (
  url: string
) => Promise<{ status: number; body: string }>;

const getWithIntermediate: FeedGet = (url) =>
  new Promise((resolve, reject) => {
    https
      .get(
        url,
        {
          ca: [...rootCertificates, INTERMEDIATE_CERT],
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("error", reject);
          res.on("end", () =>
            resolve({
              status: res.statusCode ?? 0,
              body: Buffer.concat(chunks).toString("utf8"),
            })
          );
        }
      )
      .on("error", reject);
  });

interface FeedPage {
  next?: string | null;
  results?: {
    features?: Array<{
      properties?: {
        blpu_uprn?: string | number | null;
        address_string?: string | null;
        three_column_layout_html?: string | null;
      };
    }>;
  };
}

/** `postcode` must be normalized: the feed finds nothing without the space. */
export async function fetchMoleValleyProperties(
  postcode: string,
  get: FeedGet = getWithIntermediate
): Promise<MoleValleyProperty[]> {
  const properties: MoleValleyProperty[] = [];

  for (let page = 1; page <= MAX_PAGES; page++) {
    const { status, body } = await get(
      `${FEED_BASE}/${encodeURIComponent(postcode)}?format=json&page_size=${PAGE_SIZE}&page=${page}`
    );
    if (status !== 200) {
      throw new Error(`Mole Valley lookup failed with HTTP ${status}`);
    }

    const json = JSON.parse(body) as FeedPage;
    if (!Array.isArray(json.results?.features)) {
      throw new Error("Unexpected Mole Valley feed format");
    }
    for (const { properties: p } of json.results.features) {
      if (!p?.blpu_uprn || !p.address_string) continue;
      properties.push({
        uprn: String(p.blpu_uprn).trim(),
        address: p.address_string,
        html: p.three_column_layout_html ?? "",
      });
    }
    if (!json.next) break;
  }

  return properties;
}
