import { CouncilWebsites } from "@/enums/CouncilWebsites";
import { db } from "../../index";
import { usersTable } from "../../schema";
import { eq, and } from "drizzle-orm";

export async function getPhoneNumbersWhereCouncilBoston() {
  const activeUsersInSW1A2AA = await db
    .select({ phone: usersTable.phone })
    .from(usersTable)
    .where(
      and(
        eq(usersTable.isActive, true),
        eq(usersTable.councilWebsite, CouncilWebsites.Boston)
      )
    );
  const phoneNumbers = activeUsersInSW1A2AA.map((user) => user.phone);
  return phoneNumbers;
}
