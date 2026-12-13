import { getDiscordEnv } from "../../lib/env";
import { resolveAlertsChannel } from "./resolveAlertsChannel";
import { DiscordEmbedField, sendDiscordEmbed } from "./sendDiscordEmbed";

export async function postToAlertsChannel({
  title,
  summary,
  fields = [],
  url,
}: {
  title: string;
  summary: string;
  fields?: DiscordEmbedField[];
  url?: string;
}) {
  const { alertsWebhookUrl } = getDiscordEnv();
  const resolved = alertsWebhookUrl ? null : await resolveAlertsChannel();
  // Alerts that land in the sign-up channel get a prefix so they stand out.
  const prefix = resolved?.how === "sign-up-fallback" ? "🚨 [ALERT] " : "";

  return sendDiscordEmbed({
    webhookUrl: alertsWebhookUrl,
    channelId: resolved?.channelId,
    embed: {
      color: 0xef4444,
      title: `${prefix}${title}`,
      description: summary,
      url,
      timestamp: new Date().toISOString(),
      fields,
    },
  });
}
