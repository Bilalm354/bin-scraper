import { Page } from "@playwright/test";
// import { BinCollectionDetails } from "@/interfaces/BinCollectionDetails";
// import { CouncilWebsites } from "@/enums/CouncilWebsites";
// import { constructMessage } from "../constructMessage";
// import { parseDate } from "chrono-node";
import { BinFetchData } from "../../interfaces/BinFetchData";
import { parseDate } from "chrono-node";

export async function fetchOxo({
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
      "https://eform.southoxon.gov.uk/ebase/BINZONE_DESKTOP.eb?SOVA_TAG=SOUTH&ebd=0&ebz=1_1742178640880"
    );
    await page.getByRole("textbox", { name: "Postcode" }).click();
    await page.getByRole("textbox", { name: "Postcode" }).fill(postcode);
    await page.locator("#PostcodeBtn").click();
    await page
      .getByRole("link", { name: `${houseNumber} ${street}, ${city}` })
      .click();
    const text = await page.locator("#my-slider").innerText();
    const message = text;
    const match = text.match(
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
