import { chromium } from "@playwright/test";
import { BinCollectionDetails } from "@/interfaces/BinCollectionDetails";
import { CouncilWebsites } from "@/enums/CouncilWebsites";
import { constructMessage } from "../constructMessage";
import { parseDate } from "chrono-node";

export async function fetchBostonBinCollectionSchedule({
  postcode,
  houseNumber,
}: {
  postcode: string;
  houseNumber: string;
}) {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  try {
    await page.goto(CouncilWebsites.Boston, { timeout: 60000 });
    await page.getByLabel("Property name or number (").click();
    await page.getByLabel("Property name or number (").fill(houseNumber);
    await page.getByLabel("Property name or number (").press("Tab");
    await page.getByLabel("Postcode:*").fill(postcode);
    await page.getByLabel("Postcode:*").press("Tab");
    await page.getByRole("button", { name: "Next " }).press("Enter");
    await page.getByRole("button", { name: "Next " }).click();

    // Wait for the elements containing bin collection info
    const binElements = await page.locator(
      "#BBCWASTECOLLECTIONS_SERVICE_JOBSDISPLAY .grid__cell .item__content"
    );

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

    const nextDateString = binCollectionDetails[0].value;

    const nextDate = parseDate(nextDateString);

    return { binCollectionDetails, message, nextDate };
  } catch (error) {
    console.error("Error fetching bin collection schedule:", error);
    throw error;
  } finally {
    await browser.close();
  }
}
