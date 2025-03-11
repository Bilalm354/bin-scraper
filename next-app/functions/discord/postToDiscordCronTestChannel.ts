"use server";

import { EmbedBuilder } from "discord.js";
import { postDiscordEmbedToChannel } from "./postDiscordEmbedToChannel";

const DISCORD_CRON_TEST_CHANNEL_ID = "1349162872785338431";

export async function postToCronTestChannel({
  id,
  phone,
  message,
}: {
  id: string;
  phone: string;
  message: string;
}) {
  const embed = new EmbedBuilder()
    .setColor(0x0099ff)
    .setTitle("Would send this message")
    .addFields(
      { name: "Id", value: id, inline: true },
      { name: "Phone", value: phone, inline: true },
      { name: "Message", value: message, inline: true }
    );

  await postDiscordEmbedToChannel({
    channelId: DISCORD_CRON_TEST_CHANNEL_ID,
    embed,
  });
}
