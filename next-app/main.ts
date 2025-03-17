// import { sendSms } from "./functions/sendSms";
import { fetchBostonBinCollectionDetails } from "./functions/bin-fetchers/fetchBostonBinCollectionDetails";
// import { getPhoneNumbersWhereCouncilBoston as getPhoneNumbersWherePostcodeBostonAndUserIsActive } from "./db/queries/users/getPhoneNumbers";
import { postBinCollectionDetailsToDiscordBinChannel as postBinCollectionDetailsToBostonDiscordBinChannel } from "./functions/discord/postBinCollectionDetailsToDiscordBinChannel";
import { client } from "./db";
import { parsedEnvs } from "./parsedEnvs";
import { chromium } from "@playwright/test";

export async function postToBostonBinDiscordChannel() {
  const { HOUSE_NUMBER, POSTCODE } = parsedEnvs;
  const browser = await chromium.launch();
  const page = await browser.newPage();

  const { binCollectionDetails } = await fetchBostonBinCollectionDetails({
    houseNumber: HOUSE_NUMBER,
    postcode: POSTCODE,
    page,
  });

  if (!binCollectionDetails) {
    return;
  }

  await postBinCollectionDetailsToBostonDiscordBinChannel(binCollectionDetails);

  // const phoneNumbers: string[] =
  //   await getPhoneNumbersWherePostcodeBostonAndUserIsActive();
  // for (const phoneNumber of phoneNumbers) {
  //   await sendSms({
  //     to: phoneNumber,
  //     message,
  //   });
  // }
  if (client) {
    client.end();
  }
  browser.close();
  return;
}

postToBostonBinDiscordChannel();
