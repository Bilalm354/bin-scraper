// TODO

import { CouncilWebsites } from "./enums/CouncilWebsites";
import { client } from "./db";
import { getAllActiveUsers } from "./db/queries/users/getAllActiveUsers";
import { fetchBostonBinCollectionSchedule } from "./functions/bin-fetchers/fetchBostonBinCollectionSchedule";
import { updateUserWithNextDueDate } from "./db/queries/users/updateUserWithNextDueDate";
import { isLessThan24HoursAway } from "./functions/date/isLessThan24HoursAway";
// import { sendSms } from "./functions/sendSms";
import { hasDatePassed } from "./functions/date/hasDatePassed";

// TODO: see how long this take to run
// TODO: add monitoring
// TODO: optimization : if people have the same postcode then don't run multiple web scrapes
// TODO: retry github action on failure
// TODO: ensure no double message sending
// runs on cron every day - 7pm
// it might make sense to separate message sending from updating db
// could update db first
// then message just based on db

async function main() {
  console.timeLog("Running new main");
  await updateNextDueDates();
  await sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture();

  if (client) {
    client.end();
  }
}

main();

async function sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture() {
  const users = await getAllActiveUsers();
  for (const user of users) {
    const { binIsNextDueOnTimestamp } = user;

    if (
      binIsNextDueOnTimestamp &&
      isLessThan24HoursAway(binIsNextDueOnTimestamp)
    ) {
      console.log("less than 24 hours away");
      // await sendSms({
      //   to: phone,
      //   message: "less than 24 hours away -- todo put real message here",
      // });
      //     sendMessageToUser
      //     saveToTableThatMessageSentOnThisDate
      //     updaateNextBinDay - might not be able to do for all
    }
  }
}

async function updateNextDueDates() {
  const users = await getAllActiveUsers();
  for (const user of users) {
    const {
      binIsNextDueOnTimestamp,
      houseNumber,
      postcode,
      councilWebsite,
      id,
    } = user;
    try {
      const isMissingNextDueDate = !binIsNextDueOnTimestamp;
      const hasNextDueDatePassed =
        binIsNextDueOnTimestamp && hasDatePassed(binIsNextDueOnTimestamp);

      if (isMissingNextDueDate || hasNextDueDatePassed) {
        console.log({ id, isMissingNextDueDate, hasNextDueDatePassed });
        const { binCollectionDetails, message, nextDate } =
          await fetchBinCollectionSchedule({
            postcode,
            houseNumber: String(houseNumber),
            councilWebsite: councilWebsite as CouncilWebsites, // improve typing here
          });
        console.log({ binCollectionDetails, message, nextDate });
        if (!nextDate) {
          console.error("No new next date");
          continue;
        }
        await updateUserWithNextDueDate({ id, date: nextDate });
        continue;
      } else {
        console.log({ id, msg: "User already has a bin is next due date" });
      }

      if (isLessThan24HoursAway(binIsNextDueOnTimestamp)) {
        console.log("less than 24 hours away");
        // await sendSms({
        //   to: phone,
        //   message: "less than 24 hours away -- todo put real message here",
        // });
        //     sendMessageToUser
        //     saveToTableThatMessageSentOnThisDate
        //     updaateNextBinDay - might not be able to do for all
      }
    } catch (error) {
      console.error({ msg: "Errored on user", id, error });
    } finally {
    }
  }
}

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
    case CouncilWebsites.StHelens:
      break;
    default:
      break;
  }
  throw new Error("Function not implemented.");
}
