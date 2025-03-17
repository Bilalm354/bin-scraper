"use server";

import { EmbedBuilder } from "discord.js";
import { postDiscordEmbedToChannel } from "./postDiscordEmbedToChannel";

const DISCORD_CRON_TEST_CHANNEL_ID = "1351015880418656368";

export async function postToSentMessages({
  to,
  message,
}: {
  to: string;
  message: string;
}) {
  const embed = new EmbedBuilder()
    .setColor(0x0099ff)
    .setTitle("Message sent")
    .addFields(
      { name: "To", value: to, inline: true },
      { name: "Message", value: message, inline: true }
    );

  await postDiscordEmbedToChannel({
    channelId: DISCORD_CRON_TEST_CHANNEL_ID,
    embed,
  });
}
