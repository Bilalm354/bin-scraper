import { CouncilWebsites } from "./enums/CouncilWebsites";
import { client } from "./db";
import { getAllActiveUsers } from "./db/queries/users/getAllActiveUsers";
import { updateUserWithNextDueDateAndMessage } from "./db/queries/users/updateUserWithNextDueDate";
import { isLessThan24HoursAway } from "./functions/date/isLessThan24HoursAway";
import { hasDatePassed } from "./functions/date/hasDatePassed";
import { fetchBinCollectionSchedule } from "./functions/bin-fetchers/fetchBinCollectionSchedule";
import { chromium } from "@playwright/test";
import { sendSms } from "./functions/sendSms";

// TODO: ensure no double message sending

async function newMain() {
  console.timeLog("Running new main");
  await updateNextDueDatesAndMessages();
  await sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture();

  if (client) {
    client.end();
  }
}

newMain();

async function sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture() {
  console.log({
    functionName:
      sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture.name,
  });
  const users = await getAllActiveUsers();
  for (const user of users) {
    const { binIsNextDueOnTimestamp, id, nextMessageToSend, phone } = user; // can get phone from user for sms sending
    console.log({
      binIsNextDueOnTimestamp,
      id,
      message: "Checking whether to send message for user",
    });
    if (
      binIsNextDueOnTimestamp &&
      isLessThan24HoursAway(binIsNextDueOnTimestamp)
    ) {
      console.log({ msg: "Less than 24 hours away", id });

      if (nextMessageToSend) {
        await sendSms({
          to: phone,
          message: nextMessageToSend,
        });
      } else {
        console.error("No Message To Send!");
      }
      //     saveToTableThatMessageSentOnThisDate
      //     updaateNextBinDay - might not be able to do for all
    } else {
      console.log({
        msg: "More than 24 hours away so not sending message",
        id,
      });
    }
  }
}

async function updateNextDueDatesAndMessages() {
  console.log(updateNextDueDatesAndMessages.name);
  const users = await getAllActiveUsers();
  for (const user of users) {
    const {
      binIsNextDueOnTimestamp,
      houseNumber,
      postcode,
      councilWebsite,
      id,
      street,
      city,
      nextMessageToSend,
    } = user;
    console.log({ id });
    try {
      const isMissingNextDueDate = !binIsNextDueOnTimestamp;
      const hasNextDueDatePassed =
        binIsNextDueOnTimestamp && hasDatePassed(binIsNextDueOnTimestamp);
      console.log({ id, isMissingNextDueDate, hasNextDueDatePassed });

      if (isMissingNextDueDate || hasNextDueDatePassed || !nextMessageToSend) {
        console.log({
          id,
          isMissingNextDueDate,
          hasNextDueDatePassed,
          nextMessageToSend,
        });

        const browser = await chromium.launch();
        const page = await browser.newPage();

        const { message, nextDate } = await fetchBinCollectionSchedule({
          postcode,
          houseNumber: String(houseNumber),
          councilWebsite: councilWebsite as CouncilWebsites, // improve typing here
          city,
          street,
          page,
        });

        browser.close();
        if (!nextDate) {
          console.error("No new next date");
          continue;
        }
        console.log({ msg: "Updating user with next due date", id, nextDate });
        await updateUserWithNextDueDateAndMessage({
          id,
          date: nextDate,
          message,
        });
        continue;
      } else {
        console.log({
          id,
          msg: "User already has a bin is next due date and it is in the future",
        });
      }
    } catch (error) {
      console.error({ msg: "Errored on user", id, error });
    } finally {
    }
  }
}
