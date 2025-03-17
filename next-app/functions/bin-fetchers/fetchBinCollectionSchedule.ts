import { CouncilWebsites } from "../../enums/CouncilWebsites";
import { fetchBostonBinCollectionDetails } from "./fetchBostonBinCollectionDetails";
import { BinCollectionDetails } from "../../interfaces/BinCollectionDetails";
import { Page } from "@playwright/test";

export async function fetchBinCollectionSchedule({
  postcode,
  houseNumber,
  councilWebsite,
  city,
  street,
  page,
}: {
  postcode: string;
  houseNumber: string;
  councilWebsite: CouncilWebsites;
  city?: string | null;
  street?: string | null;
  page: Page;
}): Promise<{
  binCollectionDetails?: BinCollectionDetails[];
  message: string;
  nextDate: Date | null;
}> {
  switch (councilWebsite) {
    case CouncilWebsites.Boston:
      const bostonBinData = await fetchBostonBinCollectionDetails({
        postcode,
        houseNumber,
        page,
        city,
        street,
      });
      return bostonBinData;
    case CouncilWebsites.StHelens:
      throw new Error();
    default:
      throw new Error();
  }
}
