import { z } from "zod";
import { normalizeUkPhone } from "./normalize";

export type SmsMode = "dry-run" | "test" | "live";

const dbEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
});

export function getDbEnv() {
  return dbEnvSchema.parse({
    DATABASE_URL: process.env.DATABASE_URL,
  });
}

const smsModeSchema = z.enum(["dry-run", "test", "live"]).default("dry-run");

export interface SmsEnv {
  SMS_MODE: SmsMode;
  SMS_TEST_ALLOWLIST: string[];
  VOODOO_SMS_API_KEY?: string;
}

export function getSmsEnv(): SmsEnv {
  const mode = smsModeSchema.parse(process.env.SMS_MODE || undefined);
  const rawAllowlist = (process.env.SMS_TEST_ALLOWLIST ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const allowlist = rawAllowlist.map((entry) => normalizeUkPhone(entry));
  const apiKey = process.env.VOODOO_SMS_API_KEY?.trim() || undefined;

  if (mode !== "dry-run" && !apiKey) {
    throw new Error(
      `VOODOO_SMS_API_KEY is required when SMS_MODE is "${mode}"`
    );
  }

  return {
    SMS_MODE: mode,
    SMS_TEST_ALLOWLIST: allowlist,
    VOODOO_SMS_API_KEY: apiKey,
  };
}

export interface DiscordEnv {
  signupsWebhookUrl?: string;
  sentWebhookUrl?: string;
  testWebhookUrl?: string;
  alertsWebhookUrl?: string;
  discordToken?: string;
  signUpChannelId?: string;
  sentChannelId?: string;
  testChannelId?: string;
  alertsChannelId?: string;
}

function optionalNonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function getDiscordEnv(): DiscordEnv {
  return {
    signupsWebhookUrl: optionalNonEmpty(process.env.DISCORD_SIGNUPS_WEBHOOK_URL),
    sentWebhookUrl: optionalNonEmpty(process.env.DISCORD_SENT_WEBHOOK_URL),
    testWebhookUrl: optionalNonEmpty(process.env.DISCORD_TEST_WEBHOOK_URL),
    alertsWebhookUrl: optionalNonEmpty(process.env.DISCORD_ALERTS_WEBHOOK_URL),
    discordToken: optionalNonEmpty(process.env.DISCORD_TOKEN),
    signUpChannelId: optionalNonEmpty(process.env.DISCORD_NEW_SIGN_UP_CHANNEL_ID),
    sentChannelId: optionalNonEmpty(process.env.DISCORD_SENT_CHANNEL_ID),
    testChannelId: optionalNonEmpty(process.env.DISCORD_TEST_CHANNEL_ID),
    alertsChannelId: optionalNonEmpty(process.env.DISCORD_ALERTS_CHANNEL_ID),
  };
}

export function getAppEnv() {
  const rawUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  return {
    NEXT_PUBLIC_APP_URL: rawUrl || "https://binday.org",
  };
}

export function getGitHubEnv() {
  return {
    githubToken: optionalNonEmpty(process.env.GITHUB_TOKEN),
    githubRepository:
      optionalNonEmpty(process.env.GITHUB_REPOSITORY) || "Bilalm354/bin-scraper",
  };
}

export function getAddressLookupEnv() {
  return {
    osPlacesApiKey: optionalNonEmpty(process.env.OS_PLACES_API_KEY),
  };
}

export function getCronEnv() {
  return {
    cronSecret: optionalNonEmpty(process.env.CRON_SECRET),
  };
}

export function getAuthEnv() {
  const otpSecret = optionalNonEmpty(process.env.OTP_SECRET);
  if (!otpSecret && process.env.NODE_ENV === "production") {
    throw new Error("OTP_SECRET is required in production");
  }
  return {
    otpSecret: otpSecret || "dev-only-insecure-otp-secret",
    adminPassword: optionalNonEmpty(process.env.ADMIN_PASSWORD),
  };
}
