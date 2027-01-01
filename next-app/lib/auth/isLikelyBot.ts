import { checkBotId } from "botid/server";
import { recordBotCheckBlock } from "./botCheckBlocks";
import { logError } from "../errors/logError";

const TIMEOUT_MS = 4000;

/**
 * Vercel BotID check, run before a paid SMS code is sent.
 *
 * If the check itself fails or is slow, the visitor is let through: real people
 * matter more, and the hourly and daily code limits still cap the cost.
 */
export async function isLikelyBot(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { isBot } = await Promise.race([
      checkBotId({ advancedOptions: { checkLevel: "basic" } }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timed out")), TIMEOUT_MS);
      }),
    ]);
    if (isBot) {
      console.warn({ msg: "Sign-up code blocked by bot check" });
      await recordBotCheckBlock().catch(async (error) => {
        await logError("Failed to record bot check block", error);
      });
    }
    return Boolean(isBot);
  } catch (error) {
    await logError("Bot check unavailable; allowing the request", error);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
