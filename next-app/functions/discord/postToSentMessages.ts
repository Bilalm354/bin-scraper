import { getDiscordEnv } from "../../lib/env";
import type { SmsMode } from "../../lib/env";
import { sendDiscordEmbed } from "./sendDiscordEmbed";

export async function postToSentMessages({
  userId,
  segments,
  mode,
  collectionDate,
}: {
  userId?: number;
  segments: number;
  mode: SmsMode;
  collectionDate?: string;
}) {
  const { sentWebhookUrl, sentChannelId } = getDiscordEnv();

  const fields = [
    {
      name: "User ID",
      value: userId !== undefined ? String(userId) : "n/a",
      inline: true,
    },
    { name: "Mode", value: mode, inline: true },
    { name: "Segments", value: String(segments), inline: true },
  ];

  if (collectionDate) {
    fields.push({
      name: "Collection Date",
      value: collectionDate,
      inline: true,
    });
  }

  return sendDiscordEmbed({
    webhookUrl: sentWebhookUrl,
    channelId: sentChannelId,
    embed: {
      color: 0x22c55e,
      title: "SMS Sent",
      timestamp: new Date().toISOString(),
      fields,
    },
  });
}
