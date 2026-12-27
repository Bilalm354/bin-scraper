/** Answers to "How did you hear about us?". The key is what we save. */
export const HEARD_FROM_OPTIONS = {
  search: "Google or search",
  friend: "Friend or neighbour",
  linkedin: "LinkedIn",
  facebook: "Facebook",
  other: "Somewhere else",
} as const;

export type HeardFrom = keyof typeof HEARD_FROM_OPTIONS;

export function isHeardFrom(value: unknown): value is HeardFrom {
  return typeof value === "string" && Object.hasOwn(HEARD_FROM_OPTIONS, value);
}
