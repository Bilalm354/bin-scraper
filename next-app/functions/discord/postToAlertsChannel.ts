import { getDiscordEnv } from "../../lib/env";
import { resolveAlertsChannel } from "./resolveAlertsChannel";
import { DiscordEmbedField, sendDiscordEmbed } from "./sendDiscordEmbed";

export async function postToAlertsChannel({
  title,
  summary,
  fields = [],
  url,
  kind = "alert",
}: {
  title: string;
  summary: string;
  fields?: DiscordEmbedField[];
  url?: string;
  /** "info" is for news that needs no action. */
  kind?: "alert" | "info";
}) {
  const { alertsWebhookUrl } = getDiscordEnv();
  const resolved = alertsWebhookUrl ? null : await resolveAlertsChannel();
  // Alerts that land in the sign-up channel get a prefix so they stand out.
  const prefix = kind === "alert" && resolved?.how === "sign-up-fallback" ? "🚨 [ALERT] " : "";

  return sendDiscordEmbed({
    webhookUrl: alertsWebhookUrl,
    channelId: resolved?.channelId,
    embed: {
      color: kind === "alert" ? 0xef4444 : 0x3b82f6,
      title: `${prefix}${title}`,
      description: summary,
      url,
      timestamp: new Date().toISOString(),
      fields,
    },
  });
}
