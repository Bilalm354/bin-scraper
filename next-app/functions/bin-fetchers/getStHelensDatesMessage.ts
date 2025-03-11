import { CouncilWebsites } from "@/enums/CouncilWebsites";
import { chromium } from "@playwright/test";

export async function getStHelensDatesMessage(postcode: string) {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  try {
    await page.goto(CouncilWebsites.StHelens);
    await page.getByRole("textbox", { name: "Postcode*" }).click();
    await page.getByRole("textbox", { name: "Postcode*" }).fill(postcode);
    await page.getByRole("button", { name: "Find Address " }).click();
    await page
      .locator("a")
      .filter({ hasText: "We have found 50 addresses" })
      .click();
    page.getByRole("combobox", { name: "Select an address*" });
    await page
      .locator("a")
      .filter({ hasText: "We have found 50 addresses" })
      .click();
    await page
      .getByRole("combobox", { name: "Select an address*" })
      .press("ArrowDown");
    await page
      .getByRole("combobox", { name: "Select an address*" })
      .press("ArrowDown");
    await page
      .getByRole("combobox", { name: "Select an address*" })
      .press("ArrowDown");
    await page
      .getByRole("combobox", { name: "Select an address*" })
      .press("ArrowUp");
    await page
      .getByRole("combobox", { name: "Select an address*" })
      .press("ArrowUp");
    await page
      .getByRole("combobox", { name: "Select an address*" })
      .press("Enter");

    await page.getByRole("button", { name: "Next " }).click();

    const locator = page.locator(
      "#RESIDENTCOLLECTIONDATES_PAGE2_PROPERTYDETAILSSELECTEDADDRESS"
    );

    const textContents = await locator.allTextContents();

    // Extract the specific "Your next collection day is ..." text
    const nextCollectionDayMessage = textContents.find((text) =>
      text.includes("Your next collection day is")
    );

    if (!nextCollectionDayMessage) {
      throw new Error("Next collection day message not found.");
    }

    // Clean up the message for better formatting
    let formattedMessage = nextCollectionDayMessage
      .split("Upcoming collection days")[0] // Get everything before "Upcoming collection days"
      .trim() // Remove extra spaces
      .replace(/\n/g, ". ") // Replace newlines with spaces
      .replace(/ +/g, " "); // Replace multiple spaces with a single space

    // Ensure proper punctuation and sentence structure
    formattedMessage = formattedMessage.replace(/(\s*([.!?]))/g, "$2"); // Ensure no space before punctuation.
    if (!formattedMessage.endsWith(".")) {
      formattedMessage += "."; // Add full stop if missing.
    }

    console.log({ formattedMessage });

    return formattedMessage;
  } catch (error) {
    console.log({ error });
    throw new Error();
  } finally {
    await browser.close();
  }
}
