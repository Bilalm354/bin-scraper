import { db } from "@/db";
import { usersTable } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function updateUserWithLastMessageSent({
  id,
  message,
}: {
  id: number;
  message: string;
}) {
  await db
    .update(usersTable)
    .set({ lastMessageSent: message })
    .where(eq(usersTable.id, id));
}
