"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usersTable } from "@/db/schema";
import { isHeardFrom } from "@/lib/visits/heardFrom";

/** Saves how a new user says they found us. The token proves it is their row. */
export async function saveHeardFrom(input: {
  token: string;
  answer: string;
}): Promise<{ ok: boolean }> {
  const { token, answer } = input ?? {};
  if (typeof token !== "string" || !token || !isHeardFrom(answer)) {
    return { ok: false };
  }
  try {
    const updated = await db
      .update(usersTable)
      .set({ heardFrom: answer })
      .where(eq(usersTable.manageToken, token))
      .returning({ id: usersTable.id });
    return { ok: updated.length === 1 };
  } catch (error) {
    console.error({
      msg: "Failed saving how a user heard about us",
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false };
  }
}
