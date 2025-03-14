import { db } from "../../index";
import { usersTable } from "../../schema";
import { eq } from "drizzle-orm";

export async function updateUserWithNextDueDate({
  id,
  date,
}: {
  id: number;
  date: Date;
}) {
  await db
    .update(usersTable)
    .set({ binIsNextDueOnTimestamp: date })
    .where(eq(usersTable.id, id));
}
