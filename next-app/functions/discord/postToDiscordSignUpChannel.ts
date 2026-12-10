import { getDiscordEnv } from "../../lib/env";
import { sendDiscordEmbed } from "./sendDiscordEmbed";

export async function postToDiscordSignUpChannel({
  userId,
  postcodeOutcode,
  councilSlug,
}: {
  userId: number;
  postcodeOutcode: string;
  councilSlug?: string | null;
}) {
  const { signupsWebhookUrl, signUpChannelId } = getDiscordEnv();

  return sendDiscordEmbed({
    webhookUrl: signupsWebhookUrl,
    channelId: signUpChannelId,
    embed: {
      color: 0x0099ff,
      title: "New Sign-Up",
      timestamp: new Date().toISOString(),
      fields: [
        { name: "User ID", value: String(userId), inline: true },
        { name: "Outcode", value: postcodeOutcode || "unknown", inline: true },
        {
          name: "Council",
          value: councilSlug?.trim() || "pending",
          inline: true,
        },
      ],
    },
  });
}
