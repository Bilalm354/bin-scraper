// import { Page } from "@playwright/test";
// import { BinFetchData } from "../../interfaces/BinFetchData";
// import { parseDate } from "chrono-node";
// import { constructMessage } from "../constructMessage"; // Assuming you have a message constructor
// import { BinCollectionDetails } from "@/interfaces/BinCollectionDetails";

// export async function fetchCamden({
//   postcode,
//   houseNumber,
//   street,
//   page,
// }: {
//   postcode: string;
//   houseNumber: string;
//   street?: string | null;
//   page: Page;
// }): Promise<BinFetchData> {
//   try {
//     throw Error("not yet implemented");
//     await page.goto("https://environmentservices.camden.gov.uk/property?");
//     await page
//       .getByRole("textbox", { name: "Enter your street name or" })
//       .click();
//     await page
//       .getByRole("textbox", { name: "Enter your street name or" })
//       .fill(postcode);
//     await page
//       .getByRole("textbox", { name: "Enter your street name or" })
//       .press("Enter");
//     await page.getByRole("button", { name: "Look up property" }).click();
//     await page.getByRole("link", { name: `${houseNumber} ${street},` }).click();

//     // Extract the bin collection tables and process each one
//     const binTypes = [
//       "Domestic rubbish collection",
//       "Domestic food collection",
//       "Domestic recycling collection",
//     ];

//     const binCollectionDetails: BinCollectionDetails[] = [];

//     for (const binType of binTypes) {
//       const binHeading = page.getByRole("heading", { name: binType });

//       if (binType && nextCollectionDate) {
//         const date = nextCollectionDate?.split("Next collection:")[1]?.trim();
//         binCollectionDetails.push({
//           name: binType.trim(),
//           value: date || "No date available",
//           inline: false,
//         });
//       }
//     }

//     const message = constructMessage(binCollectionDetails);
//     console.log({ message });
//     console.log({ binCollectionDetails });

//     const nextDateString = binCollectionDetails[0]?.value; // TODO: get earliest not just any

//     const nextDate = parseDate(nextDateString);

//     return { binCollectionDetails, message, nextDate };
//   } catch (error) {
//     console.error("Error fetching bin collection schedule:", error);
//     throw error;
//   }
// }
