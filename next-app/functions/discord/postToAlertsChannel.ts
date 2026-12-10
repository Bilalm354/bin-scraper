import { getDiscordEnv } from "../../lib/env";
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
  const { alertsWebhookUrl, alertsChannelId } = getDiscordEnv();

  return sendDiscordEmbed({
    webhookUrl: alertsWebhookUrl,
    channelId: alertsChannelId,
    embed: {
      color: 0xef4444,
      title,
      description: summary,
      url,
      timestamp: new Date().toISOString(),
      fields,
    },
  });
}
