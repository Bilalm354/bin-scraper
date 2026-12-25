import { initBotId } from "botid/client/core";
import { BOT_CHECK_PATHS } from "./lib/auth/botCheckPaths";

// The check level must match `isLikelyBot`, or every visitor is treated as a bot.
initBotId({
  protect: BOT_CHECK_PATHS.map((path) => ({
    path,
    method: "POST",
    advancedOptions: { checkLevel: "basic" as const },
  })),
});
