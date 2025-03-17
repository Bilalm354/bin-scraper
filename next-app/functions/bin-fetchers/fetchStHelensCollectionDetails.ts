import { Page } from "@playwright/test";
// import { BinCollectionDetails } from "@/interfaces/BinCollectionDetails";
// import { CouncilWebsites } from "@/enums/CouncilWebsites";
// import { constructMessage } from "../constructMessage";
// import { parseDate } from "chrono-node";
import { BinFetchData } from "../../interfaces/BinFetchData";
import { parseDate } from "chrono-node";

export async function fetchStHelensCollectionDetails({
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
    await page.goto(
      "https://www.sthelens.gov.uk/article/3473/Check-your-collection-dates"
    );
    await page.getByRole("textbox", { name: "Postcode*" }).click();
    await page.getByRole("textbox", { name: "Postcode*" }).fill(postcode);
    await page.getByRole("button", { name: "Find Address " }).click();
    await page
      .locator("a")
      .filter({ hasText: "We have found 50 addresses" })
      .click();
    await page
      .locator("a")
      .filter({ hasText: "We have found 50 addresses" })
      .click();
    await page
      .getByRole("combobox", { name: "Select an address*" })
      .fill(houseNumber);
    await page
      .getByRole("option", { name: `${houseNumber}, ${street}, ${city}` })
      .click();
    await page.getByRole("button", { name: "Next " }).click();
    const locator = page
      .getByRole("group", { name: "Selected address" })
      .locator("div")
      .nth(1);

    const innerText = await locator.innerText();

    const message = innerText;

    const match = innerText.match(
      /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s\d{1,2}(?:st|nd|rd|th)?\s(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/i
    );

    const dateString = match ? match[0] : null;

    if (!dateString) {
      throw new Error("Datestring missing");
    }

    const nextDate = parseDate(dateString);

    return { message, nextDate };
  } catch (error) {
    console.error("Error fetching bin collection schedule:", error);
    throw error;
  }
}
