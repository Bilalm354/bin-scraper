// TODO

import { CouncilWebsites } from "./enums/CouncilWebsites";
import { client } from "./db";
import { getAllActiveUsers } from "./db/queries/users/getAllActiveUsers";
import { fetchBostonBinCollectionSchedule } from "./functions/bin-fetchers/fetchBostonBinCollectionSchedule";

// TODO: see how long this take to run
// TODO: add monitoring
// TODO: optimization : if people have the same postcode then don't run multiple web scrapes
// TODO: retry github action on failure
// runs on cron every day - 7pm

// check each user for if their next bin day has passed
async function main() {
  console.timeLog("Running new main");

  const users = await getAllActiveUsers();
  for (const user of users) {
    const { binIsNextDueOn, houseNumber, postcode, councilWebsite } = user;
    if (!binIsNextDueOn) {
      const binSchedule = await fetchBinCollectionSchedule({
        postcode,
        houseNumber: String(houseNumber),
        councilWebsite: councilWebsite as CouncilWebsites, // TODO: improve typing here
      });
      console.log({ binSchedule });
      // get bin is next due on
    }
    // TODO: notify if due date is less than 24 hours
    // if (user.binIsNextDueOn <= 1 day away && user.messageSentOnThisDate !<= today) {
    //     sendMessageToUser
    //     saveToTableThatMessageSentOnThisDate
    //     updaateNextBinDay
    // }
    // else {
    //     do nothing
    // }
  }
  if (client) {
    client.end();
  }
}

main();

async function fetchBinCollectionSchedule({
  postcode,
  houseNumber,
  councilWebsite,
}: {
  postcode: string;
  houseNumber: string;
  councilWebsite: CouncilWebsites;
}) {
  switch (councilWebsite) {
    case CouncilWebsites.Boston:
      const bostonBinCollectionDetails = await fetchBostonBinCollectionSchedule(
        { postcode, houseNumber }
      );
      return bostonBinCollectionDetails;
      break;
    case CouncilWebsites.StHelens:
      break;
    default:
      break;
  }
  throw new Error("Function not implemented.");
}
