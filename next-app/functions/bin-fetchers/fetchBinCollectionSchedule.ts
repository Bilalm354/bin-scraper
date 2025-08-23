import { CouncilWebsites } from "../../enums/CouncilWebsites";
import { fetchBostonBinCollectionDetails } from "./fetchBostonBinCollectionDetails";
import { BinCollectionDetails } from "../../interfaces/BinCollectionDetails";
import { Page } from "@playwright/test";
import { fetchStHelensCollectionDetails } from "./fetchStHelensCollectionDetails";
import { fetchOxo } from "./fetchOxo";
// import { fetchCamden } from "./fetchCamden";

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
      return await fetchStHelensCollectionDetails({
        postcode,
        houseNumber,
        page,
        city,
        street,
      });
    case CouncilWebsites.Oxo:
      return await fetchOxo({
        postcode,
        houseNumber,
        page,
        city,
        street,
      });
    // case CouncilWebsites.Camden:
    //   return await fetchCamden({
    //     postcode,
    //     houseNumber,
    //     page,
    //     street,
    //   });
    default:
      throw new Error(`${councilWebsite} not implemented`);
  }
}
