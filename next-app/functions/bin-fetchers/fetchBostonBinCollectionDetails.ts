import { Page } from "@playwright/test";
import { BinCollectionDetails } from "@/interfaces/BinCollectionDetails";
import { CouncilWebsites } from "@/enums/CouncilWebsites";
import { constructMessage } from "../constructMessage";
import { parseDate } from "chrono-node";
import { BinFetchData } from "../../interfaces/BinFetchData";

export async function fetchBostonBinCollectionDetails({
  postcode,
  houseNumber,
  street,
  city,
  page,
}: {
  postcode: string;
  houseNumber: string;
  street?: string | null;
  city?: string | null;
  page: Page;
}): Promise<BinFetchData> {
  try {
    await page.goto(CouncilWebsites.Boston, { timeout: 60000 });
    await page.getByLabel("Property name or number (").click();
    await page.getByLabel("Property name or number (").fill(houseNumber);
    await page.getByLabel("Property name or number (").press("Tab");
    await page.getByLabel("Postcode:*").fill(postcode);
    await page.getByLabel("Postcode:*").press("Tab");
    await page.getByRole("button", { name: "Next " }).press("Enter");
    if (city && street) {
      await page.locator("a").filter({ hasText: "Select address" }).click();
      await page
        .getByRole("option", {
          name: `${houseNumber}, ${street}, ${city}, ${postcode}`,
          exact: true,
        })
        .click();
    }
    await page.getByRole("button", { name: "Next " }).click();

    // Wait for the elements containing bin collection info
    const binElements = page.locator(
      "#BBCWASTECOLLECTIONS_SERVICE_JOBSDISPLAY .grid__cell .item__content"
    );
    console.log({ binElements });

    const binCount = await binElements.count();
    const binCollectionDetails: BinCollectionDetails[] = [];

    for (let i = 0; i < binCount; i++) {
      const binType = await binElements
        .nth(i)
        .locator(".item__title a")
        .textContent();
      const binNextDate = await binElements
        .nth(i)
        .locator('div:has-text("Next:")')
        .textContent();

      if (binType && binNextDate) {
        // Extract the bin type and date properly
        const date = binNextDate.split("Next:")[1]?.trim(); // Extract the date part only
        binCollectionDetails.push({
          name: `${binType.trim()}`,
          value: `${date || "No date available"}`,
          inline: false,
        });
      }
    }

    const message = constructMessage(binCollectionDetails);
    console.log({ message });
    console.log({ binCollectionDetails });
    const nextDateString = binCollectionDetails[0].value;

    const nextDate = parseDate(nextDateString);

    return { binCollectionDetails, message, nextDate };
  } catch (error) {
    console.error("Error fetching bin collection schedule:", error);
    throw error;
  }
}
