import { CouncilWebsites } from "@/enums/CouncilWebsites";
import { BinFetchData } from "@/interfaces/BinFetchData";
import { BinCollectionDetails } from "@/interfaces/BinCollectionDetails";
import { chromium } from "@playwright/test";

export async function getStHelensDatesMessage(
  postcode: string
): Promise<BinFetchData> {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  try {
    await page.goto(CouncilWebsites.StHelens);
    await page.getByRole("textbox", { name: "Postcode*" }).fill(postcode);
    await page.getByRole("button", { name: "Find Address " }).click();

    // Wait and select the first available address
    await page.waitForSelector("a:has-text('We have found')");
    await page
      .getByRole("combobox", { name: "Select an address*" })
      .press("ArrowDown");
    await page
      .getByRole("combobox", { name: "Select an address*" })
      .press("Enter");

    await page.getByRole("button", { name: "Next " }).click();

    // Locate and extract bin collection details
    const locator = page.locator(
      "#RESIDENTCOLLECTIONDATES_PAGE2_PROPERTYDETAILSSELECTEDADDRESS"
    );
    const textContents = await locator.allTextContents();

    // Extract the collection message
    const nextCollectionDayMessage = textContents.find((text) =>
      text.includes("Your next collection day is")
    );

    if (!nextCollectionDayMessage) {
      throw new Error("Next collection day message not found.");
    }

    const formattedMessage = nextCollectionDayMessage
      .split("Upcoming collection days")[0]
      .trim()
      .replace(/\n/g, ". ")
      .replace(/ +/g, " ");

    // Extract the next collection date
    const dateMatch = formattedMessage.match(
      /\b(\d{1,2}(st|nd|rd|th)? \w+ \d{4})\b/
    );
    const nextDate = dateMatch ? new Date(dateMatch[0]) : null;

    // Extract bin collection details
    const binCollectionDetails: BinCollectionDetails[] = [];
    for (const text of textContents) {
      const match = text.match(/(\w+ Bin): (\d{1,2}(st|nd|rd|th)? \w+ \d{4})/);
      if (match) {
        binCollectionDetails.push({
          name: match[1], // Bin type (e.g., "Recycling Bin")
          value: match[2], // Date
          inline: false, // Adjust as needed
        });
      }
    }

    return { binCollectionDetails, message: formattedMessage, nextDate };
  } catch (error) {
    console.error("Error fetching bin collection data:", error);
    throw new Error("Failed to fetch bin collection details.");
  } finally {
    await browser.close();
  }
}
