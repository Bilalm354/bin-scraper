import { db } from "../../index";
import { usersTable } from "../../schema";
import { eq } from "drizzle-orm";

export async function getAllActiveUsers() {
  const activeUsers = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.isActive, true));
  return activeUsers;
}
