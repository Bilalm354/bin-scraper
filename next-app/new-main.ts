import { CouncilWebsites } from "./enums/CouncilWebsites";
import { client } from "./db";
import { getAllActiveUsers } from "./db/queries/users/getAllActiveUsers";
import { fetchBostonBinCollectionSchedule } from "./functions/bin-fetchers/fetchBostonBinCollectionSchedule";
import { updateUserWithNextDueDate } from "./db/queries/users/updateUserWithNextDueDate";
import { isLessThan24HoursAway } from "./functions/date/isLessThan24HoursAway";
// import { sendSms } from "./functions/sendSms";
import { hasDatePassed } from "./functions/date/hasDatePassed";
import { postToCronTestChannel } from "./functions/discord/postToDiscordCronTestChannel";
import { chromium } from "@playwright/test";
import { BinCollectionDetails } from "./interfaces/BinCollectionDetails";

// TODO: add monitoring
// TODO: optimization : if people have the same postcode then don't run multiple web scrapes
// TODO: ensure no double message sending

async function newMain() {
  console.timeLog("Running new main");
  await updateNextDueDates();
  await sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture();

  if (client) {
    client.end();
  }
}

newMain();

async function sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture() {
  const users = await getAllActiveUsers();
  for (const user of users) {
    const { binIsNextDueOnTimestamp, id, phone } = user;

    if (
      binIsNextDueOnTimestamp &&
      isLessThan24HoursAway(binIsNextDueOnTimestamp)
    ) {
      console.log("less than 24 hours away");

      await postToCronTestChannel({
        id: String(id),
        phone,
        message: "TODO",
      });

      // await sendSms({
      //   to: phone,
      //   message: "less than 24 hours away -- todo put real message here",
      // });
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
}): Promise<{
  binCollectionDetails: BinCollectionDetails[];
  message: string;
  nextDate: Date | null;
}> {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  switch (councilWebsite) {
    case CouncilWebsites.Boston:
      const bostonBinCollectionDetails = await fetchBostonBinCollectionSchedule(
        { postcode, houseNumber, page }
      );
      return bostonBinCollectionDetails;
    case CouncilWebsites.StHelens:
      throw new Error();
      break;
    default:
      throw new Error();
      break;
  }

  browser.close();
}
