import { getSmsEnv } from "../lib/env";
import { normalizeUkPhone } from "../lib/normalize";
import { postToCronTestChannel } from "./discord/postToDiscordCronTestChannel";
import { postToSentMessages } from "./discord/postToSentMessages";

const GSM7_BASIC_CHARS = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
);
const GSM7_EXTENDED_CHARS = new Set("^{}\\[~]|€");

export interface SmsSegmentInfo {
  encoding: "GSM-7" | "UCS-2";
  length: number;
  segments: number;
}

export function calculateSmsSegments(message: string): SmsSegmentInfo {
  let septets = 0;
  let isGsm7 = true;

  for (const ch of message) {
    if (GSM7_BASIC_CHARS.has(ch)) {
      septets += 1;
    } else if (GSM7_EXTENDED_CHARS.has(ch)) {
      septets += 2;
    } else {
      isGsm7 = false;
      break;
    }
  }

  if (isGsm7) {
    const segments = septets === 0 ? 1 : septets <= 160 ? 1 : Math.ceil(septets / 153);
    return { encoding: "GSM-7", length: septets, segments };
  }

  const ucs2Length = message.length;
  const segments =
    ucs2Length === 0 ? 1 : ucs2Length <= 70 ? 1 : Math.ceil(ucs2Length / 67);
  return { encoding: "UCS-2", length: ucs2Length, segments };
}

export interface SendSmsOptions {
  to: string;
  message: string;
  userId?: number;
  collectionDate?: string;
}

export interface SendSmsResult {
  status: "sent" | "dry-run" | "blocked";
  segments: number;
  encoding: "GSM-7" | "UCS-2";
  providerMessageId?: string;
  reason?: string;
}

export async function sendSms({
  to,
  message,
  userId,
  collectionDate,
}: SendSmsOptions): Promise<SendSmsResult> {
  const normalizedTo = normalizeUkPhone(to);
  const { encoding, length, segments } = calculateSmsSegments(message);
  const { SMS_MODE, SMS_TEST_ALLOWLIST, VOODOO_SMS_API_KEY } = getSmsEnv();

  if (segments > 1 || encoding === "UCS-2") {
    console.warn({
      msg: "SMS exceeds single GSM-7 segment",
      userId,
      encoding,
      length,
      segments,
    });
  }

  if (SMS_MODE === "dry-run") {
    console.info({
      msg: "SMS suppressed in dry-run mode",
      userId,
      segments,
      collectionDate,
    });
    try {
      await postToCronTestChannel({
        userId,
        segments,
        reason: "SMS_MODE=dry-run",
        collectionDate,
      });
    } catch {
      // Non-fatal
    }
    return {
      status: "dry-run",
      segments,
      encoding,
      reason: "SMS_MODE=dry-run",
    };
  }

  if (SMS_MODE === "test") {
    const isAllowlisted =
      SMS_TEST_ALLOWLIST.length > 0 &&
      SMS_TEST_ALLOWLIST.includes(normalizedTo);

    if (!isAllowlisted) {
      const reason =
        SMS_TEST_ALLOWLIST.length === 0
          ? "SMS_TEST_ALLOWLIST is empty"
          : "Recipient not in SMS_TEST_ALLOWLIST";
      console.warn({
        event: "sms_blocked_not_in_allowlist",
        userId,
        reason,
      });
      try {
        await postToCronTestChannel({
          userId,
          segments,
          reason,
          collectionDate,
        });
      } catch {
        // Non-fatal
      }
      return {
        status: "blocked",
        segments,
        encoding,
        reason,
      };
    }
  }

  if (SMS_MODE === "live" && process.env.NODE_ENV !== "production") {
    throw new Error("Refusing to send live SMS outside NODE_ENV=production");
  }

  if (!VOODOO_SMS_API_KEY) {
    throw new Error("VOODOO_SMS_API_KEY is missing");
  }

  const response = await fetch("https://api.voodoosms.com/sendsms", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${VOODOO_SMS_API_KEY}`,
    },
    body: JSON.stringify({
      from: "Bin Day",
      to: normalizedTo,
      msg: message,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `Voodoo SMS HTTP ${response.status} ${response.statusText}${
        errorBody ? `: ${errorBody.slice(0, 300)}` : ""
      }`
    );
  }

  const data = (await response.json()) as {
    id?: string;
    messages?: Array<{ id?: string }>;
    error?: string | { msg?: string };
  };

  if (data?.error) {
    const errMsg =
      typeof data.error === "string"
        ? data.error
        : data.error.msg || JSON.stringify(data.error);
    throw new Error(`Voodoo SMS error: ${errMsg}`);
  }

  const providerMessageId = data?.messages?.[0]?.id ?? data?.id;

  try {
    await postToSentMessages({
      userId,
      segments,
      mode: SMS_MODE,
      collectionDate,
    });
  } catch {
    // Non-fatal: SMS was already accepted by provider
  }

  return {
    status: "sent",
    segments,
    encoding,
    providerMessageId: providerMessageId ? String(providerMessageId) : undefined,
  };
}
