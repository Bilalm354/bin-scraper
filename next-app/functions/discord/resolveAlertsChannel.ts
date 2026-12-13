import { getDiscordEnv } from "../../lib/env";

const DISCORD_API = "https://discord.com/api/v10";
const GUILD_TEXT_CHANNEL = 0;
export const AUTO_ALERTS_CHANNEL_NAME = "bin-alerts";
const ALERT_NAME_PATTERN = /alert|error|watchdog|monitor|ops/i;

export interface ResolvedAlertsChannel {
  channelId: string;
  how: "configured" | "found-by-name" | "created" | "sign-up-fallback";
}

let cached: Promise<ResolvedAlertsChannel | null> | null = null;

export function clearAlertsChannelCache() {
  cached = null;
}

async function discordJson<T>(
  path: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${DISCORD_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bot ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(`Discord API ${path} responded with ${response.status}`);
  }
  return (await response.json()) as T;
}

/**
 * Works out where alerts go when no alerts webhook or channel ID is configured.
 *
 * The bot token and the sign-up channel ID are already configured, so the bot
 * looks in that same Discord server for an alerts-like text channel
 * (#alerts, #bin-alerts, #errors, ...). If none exists it tries to create
 * #bin-alerts (needs the bot's Manage Channels permission). If that is not
 * allowed, alerts go to the sign-up channel so they are never silently dropped.
 *
 * Setting DISCORD_ALERTS_CHANNEL_ID or DISCORD_ALERTS_WEBHOOK_URL still wins.
 */
export function resolveAlertsChannel(): Promise<ResolvedAlertsChannel | null> {
  if (!cached) {
    cached = doResolve().catch((error) => {
      console.warn({
        msg: "Could not resolve a Discord alerts channel",
        error: error instanceof Error ? error.message : String(error),
      });
      cached = null; // allow a retry on the next alert
      return null;
    });
  }
  return cached;
}

async function doResolve(): Promise<ResolvedAlertsChannel | null> {
  const { alertsChannelId, discordToken, signUpChannelId } = getDiscordEnv();
  if (alertsChannelId) return { channelId: alertsChannelId, how: "configured" };
  if (!discordToken || !signUpChannelId) return null;

  const fallback: ResolvedAlertsChannel = {
    channelId: signUpChannelId,
    how: "sign-up-fallback",
  };

  let guildId: string | undefined;
  try {
    const signUpChannel = await discordJson<{ guild_id?: string }>(
      `/channels/${signUpChannelId}`,
      discordToken
    );
    guildId = signUpChannel.guild_id;
  } catch {
    return fallback;
  }
  if (!guildId) return fallback;

  let channels: Array<{ id: string; name: string; type: number; parent_id?: string | null }> = [];
  try {
    channels = await discordJson(`/guilds/${guildId}/channels`, discordToken);
  } catch {
    return fallback;
  }

  const textChannels = channels.filter((c) => c.type === GUILD_TEXT_CHANNEL);
  const match =
    textChannels.find((c) => c.name === AUTO_ALERTS_CHANNEL_NAME) ??
    textChannels.find((c) => c.name === "alerts") ??
    textChannels.find((c) => ALERT_NAME_PATTERN.test(c.name));
  if (match) return { channelId: match.id, how: "found-by-name" };

  try {
    const parent = channels.find((c) => c.id === signUpChannelId)?.parent_id;
    const created = await discordJson<{ id: string }>(
      `/guilds/${guildId}/channels`,
      discordToken,
      {
        method: "POST",
        body: JSON.stringify({
          name: AUTO_ALERTS_CHANNEL_NAME,
          type: GUILD_TEXT_CHANNEL,
          topic: "Automated schedule-sync and watchdog alerts (no personal data).",
          ...(parent ? { parent_id: parent } : {}),
        }),
      }
    );
    return { channelId: created.id, how: "created" };
  } catch {
    return fallback;
  }
}
