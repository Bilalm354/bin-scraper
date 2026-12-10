import { getDiscordEnv } from "../../lib/env";

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title?: string;
  description?: string;
  color?: number;
  url?: string;
  timestamp?: string;
  fields?: DiscordEmbedField[];
}

export interface SendDiscordEmbedOptions {
  webhookUrl?: string;
  channelId?: string;
  embed: DiscordEmbed;
  throwOnError?: boolean;
}

export async function sendDiscordEmbed({
  webhookUrl,
  channelId,
  embed,
  throwOnError = false,
}: SendDiscordEmbedOptions): Promise<{ sent: boolean; target?: "webhook" | "bot" }> {
  const cleanWebhook = webhookUrl?.trim();
  const cleanChannelId = channelId?.trim();
  const { discordToken } = getDiscordEnv();

  let targetUrl: string;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  let target: "webhook" | "bot";

  if (cleanWebhook) {
    targetUrl = cleanWebhook;
    target = "webhook";
  } else if (cleanChannelId && discordToken) {
    targetUrl = `https://discord.com/api/v10/channels/${cleanChannelId}/messages`;
    headers.Authorization = `Bot ${discordToken}`;
    target = "bot";
  } else {
    console.warn({
      msg: "Skipping Discord notification: neither webhook URL nor bot token + channel ID configured",
      title: embed.title,
    });
    return { sent: false };
  }

  try {
    const response = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ embeds: [embed] }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `Discord API responded with ${response.status} ${response.statusText}${
          errorText ? `: ${errorText.slice(0, 300)}` : ""
        }`
      );
    }

    return { sent: true, target };
  } catch (error) {
    console.error({
      msg: "Failed to send Discord notification",
      target,
      title: embed.title,
      error: error instanceof Error ? error.message : String(error),
    });
    if (throwOnError) {
      throw error;
    }
    return { sent: false };
  }
}
