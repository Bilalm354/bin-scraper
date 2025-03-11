import { db } from "../../index";
import { usersTable } from "../../schema";

export async function getAllUsers() {
  const users = await db.select().from(usersTable);
  return users;
}
