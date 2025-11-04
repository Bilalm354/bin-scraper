import { test, expect, chromium, type Page } from "@playwright/test";
import { fetchBostonBinCollectionDetails } from "./fetchBostonBinCollectionDetails";
import { CouncilWebsites } from "@/enums/CouncilWebsites";

test.describe("fetchBostonBinCollectionDetails", () => {
  let page: Page;

  test.beforeEach(async () => {
    const browser = await chromium.launch({ headless: false }); // Set headless: false to watch the browser
    page = await browser.newPage();
  });

  test.afterEach(async () => {
    await page.close();
  });

  test("should fetch bin collection details for a valid address", async () => {
    const result = await fetchBostonBinCollectionDetails({
      postcode: "PE21 8RG", // Replace with a valid test postcode
      houseNumber: "1", // Replace with a valid test house number
      street: "High Street", // Replace with a valid test street
      city: "Boston", // Replace with valid test city
      page,
    });

    // Verify the structure of the response
    expect(result).toHaveProperty("binCollectionDetails");
    expect(result).toHaveProperty("message");
    expect(result).toHaveProperty("nextDate");

    // Verify bin collection details array
    expect(Array.isArray(result.binCollectionDetails)).toBe(true);
    expect(result.binCollectionDetails?.length).toBeGreaterThan(0);

    // Verify each bin collection detail has the correct structure
    for (const detail of result.binCollectionDetails || []) {
      expect(detail).toHaveProperty("name");
      expect(detail).toHaveProperty("value");
      expect(detail).toHaveProperty("inline");
      expect(typeof detail.name).toBe("string");
      expect(typeof detail.value).toBe("string");
      expect(typeof detail.inline).toBe("boolean");
    }

    // Verify message is a non-empty string
    expect(typeof result.message).toBe("string");
    expect(result.message.length).toBeGreaterThan(0);

    // Verify nextDate is a valid Date object
    expect(result.nextDate).toBeInstanceOf(Date);
  });

  test("should handle address without street and city", async () => {
    const result = await fetchBostonBinCollectionDetails({
      postcode: "PE21 8RG", // Replace with a valid test postcode
      houseNumber: "1", // Replace with a valid test house number
      page,
    });

    expect(result).toHaveProperty("binCollectionDetails");
    expect(result).toHaveProperty("message");
    expect(result).toHaveProperty("nextDate");
  });

  test("should handle errors gracefully", async () => {
    await expect(async () => {
      await fetchBostonBinCollectionDetails({
        postcode: "INVALID",
        houseNumber: "INVALID",
        page,
      });
    }).rejects.toThrow();
  });

  // Visual verification test
  test("should show correct elements on the page", async ({ page }) => {
    await page.goto(CouncilWebsites.Boston);

    // Check if form elements are visible
    await expect(page.getByLabel("Property name or number (")).toBeVisible();
    await expect(page.getByLabel("Postcode:*")).toBeVisible();
    await expect(page.getByRole("button", { name: "Next " })).toBeVisible();
  });
});

// Helper test to save screenshots of important states
test("capture screenshots of important states", async ({ page }) => {
  // Initial form
  await page.goto(CouncilWebsites.Boston);
  await page.screenshot({ path: "test-results/boston-initial-form.png" });

  // Fill form
  await page.getByLabel("Property name or number (").fill("1");
  await page.getByLabel("Postcode:*").fill("PE21 8RG");
  await page.screenshot({ path: "test-results/boston-filled-form.png" });

  // After submission (with valid data)
  await page.getByRole("button", { name: "Next " }).click();
  await page.screenshot({ path: "test-results/boston-results.png" });
});
