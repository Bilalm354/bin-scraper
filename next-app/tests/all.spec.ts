import { db } from "@/db";
import { usersTable } from "@/db/schema";
import { CouncilWebsites } from "@/enums/CouncilWebsites";
import { fetchBinCollectionSchedule } from "@/functions/bin-fetchers/fetchBinCollectionSchedule";
import { test, expect } from "@playwright/test";

test("Works for all users", async ({ page }) => {
  const allUsers = await db.select().from(usersTable);
  for (const user of allUsers) {
    const { id, postcode, houseNumber, street, city, councilWebsite } = user;

    if (id !== 1) {
      // 1 is me
      // useful for selecting a single one to do
      continue;
    }

    console.log("Testing id: ", id);
    try {
      const binSchedule = await fetchBinCollectionSchedule({
        postcode,
        houseNumber: houseNumber.toString(),
        city,
        street,
        page,
        councilWebsite: councilWebsite as CouncilWebsites,
      });

      const { message, nextDate } = binSchedule;
      console.log({ message, nextDate });
      expect(message).toBeDefined();
      expect(nextDate).toBeDefined();
    } catch (error) {
      console.error("Error with id: ", id, error);
      throw error;
    }
  }
});
