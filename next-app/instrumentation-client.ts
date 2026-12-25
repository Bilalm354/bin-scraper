import { initBotId } from "botid/client/core";

// The sign-up form's server actions post to the page it is on. The check level
// must match `isLikelyBot`, or every visitor is treated as a bot.
initBotId({
  protect: [
    { path: "/", method: "POST", advancedOptions: { checkLevel: "basic" } },
  ],
});
