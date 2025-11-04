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
  console.log({
    msg: "Starting Boston bin collection fetch",
    postcode,
    houseNumber,
    street,
    city,
    timestamp: new Date().toISOString(),
  });

  try {
    console.log({
      msg: "Navigating to Boston council website",
      url: CouncilWebsites.Boston,
      timestamp: new Date().toISOString(),
    });
    await page.goto(CouncilWebsites.Boston, { timeout: 60000 });

    // Fill in the form
    console.log({
      msg: "Filling in address form",
      timestamp: new Date().toISOString(),
    });

    try {
      await page.getByLabel("Property name or number (").click();
      await page.getByLabel("Property name or number (").fill(houseNumber);
      await page.getByLabel("Property name or number (").press("Tab");
      await page.getByLabel("Postcode:*").fill(postcode);
      await page.getByLabel("Postcode:*").press("Tab");
      await page.getByRole("button", { name: "Next " }).press("Enter");
    } catch (error) {
      console.error({
        msg: "Failed to fill initial form",
        error: error instanceof Error ? error.message : error,
        formData: { houseNumber, postcode },
        timestamp: new Date().toISOString(),
      });
      throw error;
    }

    // Handle address selection if city and street provided
    if (city && street) {
      console.log({
        msg: "Selecting specific address",
        address: `${houseNumber}, ${street}, ${city}, ${postcode}`,
        timestamp: new Date().toISOString(),
      });

      try {
        await page.locator("a").filter({ hasText: "Select address" }).click();
        await page
          .getByRole("option", {
            name: `${houseNumber}, ${street}, ${city}, ${postcode}`,
            exact: true,
          })
          .click();
      } catch (error) {
        console.error({
          msg: "Failed to select address from dropdown",
          error: error instanceof Error ? error.message : error,
          address: `${houseNumber}, ${street}, ${city}, ${postcode}`,
          timestamp: new Date().toISOString(),
        });
        throw error;
      }
    }

    await page.getByRole("button", { name: "Next " }).click();

    // Wait for and fetch bin collection info
    console.log({
      msg: "Looking for bin collection elements",
      selector:
        "#BBCWASTECOLLECTIONS_SERVICE_JOBSDISPLAY .grid__cell .item__content",
      timestamp: new Date().toISOString(),
    });

    const binElements = page.locator(
      "#BBCWASTECOLLECTIONS_SERVICE_JOBSDISPLAY .grid__cell .item__content"
    );

    const binCount = await binElements.count();
    console.log({
      msg: "Found bin elements",
      count: binCount,
      timestamp: new Date().toISOString(),
    });

    if (binCount === 0) {
      console.error({
        msg: "No bin collection elements found",
        postcode,
        houseNumber,
        timestamp: new Date().toISOString(),
      });
      throw new Error("No bin collection information found for this address");
    }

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

      console.log({
        msg: "Processing bin element",
        index: i,
        rawBinType: binType,
        rawNextDate: binNextDate,
        timestamp: new Date().toISOString(),
      });

      if (binType && binNextDate) {
        const date = binNextDate.split("Next:")[1]?.trim();
        binCollectionDetails.push({
          name: `${binType.trim()}`,
          value: `${date || "No date available"}`,
          inline: false,
        });
      } else {
        console.warn({
          msg: "Missing bin information",
          index: i,
          hasBinType: !!binType,
          hasNextDate: !!binNextDate,
          timestamp: new Date().toISOString(),
        });
      }
    }

    if (binCollectionDetails.length === 0) {
      console.error({
        msg: "No valid bin collection details found",
        binCount,
        postcode,
        houseNumber,
        timestamp: new Date().toISOString(),
      });
      throw new Error("Could not extract bin collection details from the page");
    }

    const message = constructMessage(binCollectionDetails);
    console.log({
      msg: "Generated collection message",
      message,
      detailsCount: binCollectionDetails.length,
      timestamp: new Date().toISOString(),
    });

    const nextDateString = binCollectionDetails[0].value;
    const nextDate = parseDate(nextDateString);

    if (!nextDate) {
      console.error({
        msg: "Failed to parse next collection date",
        rawDate: nextDateString,
        binType: binCollectionDetails[0].name,
        timestamp: new Date().toISOString(),
      });
      throw new Error(`Unable to parse date from string: ${nextDateString}`);
    }

    console.log({
      msg: "Successfully fetched bin collection details",
      nextDate: nextDate.toISOString(),
      binTypes: binCollectionDetails.map((b) => b.name),
      timestamp: new Date().toISOString(),
    });

    return { binCollectionDetails, message, nextDate };
  } catch (error) {
    console.error({
      msg: "Error fetching bin collection schedule",
      error: error instanceof Error ? error.message : error,
      stack: error instanceof Error ? error.stack : undefined,
      postcode,
      houseNumber,
      street,
      city,
      timestamp: new Date().toISOString(),
    });
    throw error;
  }
}
