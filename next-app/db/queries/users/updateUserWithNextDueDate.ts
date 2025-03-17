import { db } from "../../index";
import { usersTable } from "../../schema";
import { eq } from "drizzle-orm";

export async function updateUserWithNextDueDateAndMessage({
  id,
  date,
  message,
}: {
  id: number;
  date: Date;
  message: string;
}) {
  await db
    .update(usersTable)
    .set({ binIsNextDueOnTimestamp: date, nextMessageToSend: message })
    .where(eq(usersTable.id, id));
}
