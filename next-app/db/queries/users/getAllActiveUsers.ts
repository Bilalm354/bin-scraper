import { db } from "../../index";
import { usersTable } from "../../schema";
import { eq } from "drizzle-orm";

export async function getAllActiveUsers() {
  const activeUsersInSW1A2AA = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.isActive, true));
  return activeUsersInSW1A2AA;
}
