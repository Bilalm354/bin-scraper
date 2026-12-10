import { getDiscordEnv } from "../../lib/env";
import { sendDiscordEmbed } from "./sendDiscordEmbed";

export async function postToCronTestChannel({
  userId,
  segments,
  reason,
  collectionDate,
}: {
  userId?: number;
  segments: number;
  reason: string;
  collectionDate?: string;
}) {
  const { testWebhookUrl, testChannelId } = getDiscordEnv();

  const fields = [
    {
      name: "User ID",
      value: userId !== undefined ? String(userId) : "n/a",
      inline: true,
    },
    { name: "Segments", value: String(segments), inline: true },
    { name: "Reason", value: reason, inline: false },
  ];

  if (collectionDate) {
    fields.push({
      name: "Collection Date",
      value: collectionDate,
      inline: true,
    });
  }

  return sendDiscordEmbed({
    webhookUrl: testWebhookUrl,
    channelId: testChannelId,
    embed: {
      color: 0xf59e0b,
      title: "SMS Suppressed (Safe Mode)",
      timestamp: new Date().toISOString(),
      fields,
    },
  });
}
