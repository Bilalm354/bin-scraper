import { client, db } from "../../index";
import { usersTable } from "../../schema";
import { eq, and } from "drizzle-orm";

export async function getPhoneNumbersWherePostcodeBoston() {
  const activeUsersInSW1A2AA = await db
    .select({ phone: usersTable.phone })
    .from(usersTable)
    .where(
      and(eq(usersTable.isActive, true), eq(usersTable.postcode, "SW1A2AA"))
    )
    .finally(() => client.end());
  const phoneNumbers = activeUsersInSW1A2AA.map((user) => user.phone);
  return phoneNumbers;
}
