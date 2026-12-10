import fs from "node:fs";
import { chromium } from "@playwright/test";
import { closeDb } from "./db";
import { getAllActiveUsers } from "./db/queries/users/getAllActiveUsers";
import { updateUserWithLastMessageSent } from "./db/queries/users/updateUserWithLastMessageSent";
import { updateUserWithNextDueDateAndMessage } from "./db/queries/users/updateUserWithNextDueDate";
import { CouncilWebsites } from "./enums/CouncilWebsites";
import { fetchBinCollectionSchedule } from "./functions/bin-fetchers/fetchBinCollectionSchedule";
import { hasDatePassed } from "./functions/date/hasDatePassed";
import { isLessThan24HoursAway } from "./functions/date/isLessThan24HoursAway";
import { postToAlertsChannel } from "./functions/discord/postToAlertsChannel";
import { sendSms } from "./functions/sendSms";

async function newMain() {
  const startTime = new Date();
  let failureCount = 0;

  console.log({
    msg: "Starting main process",
    timestamp: startTime.toISOString(),
  });

  try {
    console.log("Step 1: Updating next due dates and messages");
    failureCount += await updateNextDueDatesAndMessages();

    console.log(
      "Step 2: Sending messages for users with collections in next 24h"
    );
    failureCount +=
      await sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture();

    if (failureCount > 0) {
      process.exitCode = 1;
      await postToAlertsChannel({
        title: "Bin Scraper Run Had Failures",
        summary: `${failureCount} user operation(s) failed during scheduled run.`,
        fields: [{ name: "Failures", value: String(failureCount), inline: true }],
      });
    }
  } catch (error) {
    process.exitCode = 1;
    console.error({
      msg: "Critical error in main process",
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
    });
    await postToAlertsChannel({
      title: "Bin Scraper Critical Error",
      summary: error instanceof Error ? error.message : String(error),
    });
  } finally {
    await closeDb();
    console.log({
      msg: "Main process completed",
      durationMs: Date.now() - startTime.getTime(),
      failureCount,
      endTime: new Date().toISOString(),
    });
  }
}

newMain();

async function sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture(): Promise<number> {
  let failures = 0;
  const users = await getAllActiveUsers();

  console.log({
    msg: "Retrieved active users for SMS check",
    userCount: users.length,
  });

  for (const user of users) {
    const {
      binIsNextDueOnTimestamp,
      id,
      nextMessageToSend,
      phone,
      lastMessageSent,
    } = user;

    if (
      binIsNextDueOnTimestamp &&
      isLessThan24HoursAway(binIsNextDueOnTimestamp)
    ) {
      if (!nextMessageToSend) {
        console.warn({
          msg: "No message to send",
          userId: id,
          binDueDate: binIsNextDueOnTimestamp.toISOString(),
        });
        continue;
      }

      if (lastMessageSent === nextMessageToSend) {
        console.log({ msg: "Skipping - message already sent", userId: id });
        continue;
      }

      try {
        const smsResult = await sendSms({
          to: phone,
          message: nextMessageToSend,
          userId: id,
          collectionDate: binIsNextDueOnTimestamp.toISOString().slice(0, 10),
        });

        console.log({
          msg: "SMS processing result",
          userId: id,
          status: smsResult.status,
          segments: smsResult.segments,
        });

        if (smsResult.status === "sent") {
          await updateUserWithLastMessageSent({
            id,
            message: nextMessageToSend,
          });
        }
      } catch (error) {
        failures += 1;
        console.error({
          msg: "Failed to send SMS or update user",
          userId: id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  return failures;
}

async function updateNextDueDatesAndMessages(): Promise<number> {
  let failures = 0;
  const users = await getAllActiveUsers();

  console.log({
    msg: "Retrieved active users for schedule updates",
    userCount: users.length,
  });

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

    const isMissingNextDueDate = !binIsNextDueOnTimestamp;
    const hasNextDueDatePassed =
      binIsNextDueOnTimestamp && hasDatePassed(binIsNextDueOnTimestamp);

    if (!isMissingNextDueDate && !hasNextDueDatePassed && nextMessageToSend) {
      console.log({
        userId: id,
        councilWebsite,
        msg: "Schedule still current; skipping fetch",
      });
      continue;
    }

    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    try {
      const result = await fetchBinCollectionSchedule({
        postcode,
        houseNumber: String(houseNumber),
        councilWebsite: councilWebsite as CouncilWebsites,
        city,
        street,
        page,
      });

      if (!result.nextDate) {
        failures += 1;
        console.error({
          msg: "No next date found",
          userId: id,
          councilWebsite,
        });
        continue;
      }

      await updateUserWithNextDueDateAndMessage({
        id,
        date: result.nextDate,
        message: result.message,
      });

      console.log({
        msg: "Successfully updated user schedule",
        userId: id,
        councilWebsite,
        nextDate: result.nextDate.toISOString(),
      });
    } catch (error) {
      failures += 1;
      fs.mkdirSync("artifacts", { recursive: true });
      await page
        .screenshot({ path: `artifacts/error_screenshot_user_${id}.png` })
        .catch(() => {});
      console.error({
        msg: "Failed to fetch or update collection schedule",
        userId: id,
        councilWebsite,
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      await browser.close();
    }
  }

  return failures;
}
