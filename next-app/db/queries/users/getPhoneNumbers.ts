import { CouncilWebsites } from "@/enums/CouncilWebsites";
import { db } from "../../index";
import { usersTable } from "../../schema";
import { eq, and } from "drizzle-orm";

export async function getPhoneNumbersWhereCouncilBoston() {
  const activeUsersInPE219QY = await db
    .select({ phone: usersTable.phone })
    .from(usersTable)
    .where(
      and(
        eq(usersTable.isActive, true),
        eq(usersTable.councilWebsite, CouncilWebsites.Boston)
      )
    );
  const phoneNumbers = activeUsersInPE219QY.map((user) => user.phone);
  return phoneNumbers;
}
