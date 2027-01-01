import type { Instrumentation } from "next";

/** Saves errors that no code caught. */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  _request,
  context
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logError } = await import("./lib/errors/logError");
  // The route pattern, never the real path: /r/ paths hold private tokens.
  await logError(`Uncaught error in ${context.routePath}`, error);
};
