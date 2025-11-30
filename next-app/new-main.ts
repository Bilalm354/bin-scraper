import { CouncilWebsites } from "./enums/CouncilWebsites";
import { client } from "./db";
import { getAllActiveUsers } from "./db/queries/users/getAllActiveUsers";
import { updateUserWithNextDueDateAndMessage } from "./db/queries/users/updateUserWithNextDueDate";
import { isLessThan24HoursAway } from "./functions/date/isLessThan24HoursAway";
import { hasDatePassed } from "./functions/date/hasDatePassed";
import { fetchBinCollectionSchedule } from "./functions/bin-fetchers/fetchBinCollectionSchedule";
import { chromium } from "@playwright/test";
import { sendSms } from "./functions/sendSms";
import { updateUserWithLastMessageSent } from "./db/queries/users/updateUserWithLastMessageSent";

async function newMain() {
  const startTime = new Date();
  console.log({
    msg: "Starting main process",
    timestamp: startTime.toISOString(),
  });
  console.time("Running new main");

  try {
    console.log("Step 1: Updating next due dates and messages");
    await updateNextDueDatesAndMessages();

    console.log(
      "Step 2: Sending messages for users with collections in next 24h"
    );
    await sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture();
  } catch (error) {
    console.error({
      msg: "Critical error in main process",
      error: error instanceof Error ? error.message : error,
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: new Date().toISOString(),
    });
    process.exit(1);
  } finally {
    if (client) {
      console.log("Closing database connection");
      await client.end();
    }
    const endTime = new Date();
    const duration = endTime.getTime() - startTime.getTime();
    console.log({
      msg: "Main process completed",
      durationMs: duration,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
    });
    console.timeEnd("Running new main");
    process.exit(0);
  }
}

newMain();

async function sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture() {
  console.log({
    msg: "Starting message sending process",
    function:
      sendMessageForAllActiveUsersWhereNextDueIsLessThan24HoursInTheFuture.name,
    timestamp: new Date().toISOString(),
  });

  const users = await getAllActiveUsers();
  console.log({
    msg: "Retrieved active users",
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

    console.log({
      msg: "Processing user",
      id,
      binIsNextDueOnTimestamp: binIsNextDueOnTimestamp?.toISOString(),
      hasNextDueDate: !!binIsNextDueOnTimestamp,
      hasMessage: !!nextMessageToSend,
      phone: phone ? `${phone.slice(0, 3)}...${phone.slice(-4)}` : undefined, // Partial phone for privacy
      timestamp: new Date().toISOString(),
    });

    if (
      binIsNextDueOnTimestamp &&
      isLessThan24HoursAway(binIsNextDueOnTimestamp)
    ) {
      console.log({
        msg: "Collection due within 24 hours",
        id,
        dueDate: binIsNextDueOnTimestamp.toISOString(),
        currentTime: new Date().toISOString(),
      });

      const messageAlreadySent = lastMessageSent === nextMessageToSend;
      console.log({
        msg: "Checking message status",
        id,
        messageAlreadySent,
        lastMessageSent,
        hasNextMessage: !!nextMessageToSend,
      });

      if (nextMessageToSend) {
        if (messageAlreadySent) {
          console.log({
            msg: "Skipping - Message already sent",
            id,
            lastMessageSent,
            nextMessageToSend,
          });
          continue;
        }

        console.log({
          msg: "Sending SMS message",
          id,
          messageLength: nextMessageToSend.length,
          timestamp: new Date().toISOString(),
        });

        try {
          await sendSms({
            to: phone,
            message: nextMessageToSend,
          });
          console.log({
            msg: "SMS sent successfully",
            id,
            timestamp: new Date().toISOString(),
          });

          await updateUserWithLastMessageSent({
            id,
            message: nextMessageToSend,
          });
          console.log({
            msg: "Updated user's last message status",
            id,
            timestamp: new Date().toISOString(),
          });
        } catch (error) {
          console.error({
            msg: "Failed to send SMS or update user",
            id,
            error: error instanceof Error ? error.message : error,
            timestamp: new Date().toISOString(),
          });
        }
      } else {
        console.warn({
          msg: "No message to send",
          id,
          binDueDate: binIsNextDueOnTimestamp.toISOString(),
          lastMessageSent,
          timestamp: new Date().toISOString(),
        });
      }
    } else {
      console.log({
        msg: "More than 24 hours away so not sending message",
        id,
      });
    }
  }
}

async function updateNextDueDatesAndMessages() {
  console.log({
    msg: "Starting update process",
    function: updateNextDueDatesAndMessages.name,
    timestamp: new Date().toISOString(),
  });

  const users = await getAllActiveUsers();
  console.log({
    msg: "Retrieved active users for updates",
    userCount: users.length,
    timestamp: new Date().toISOString(),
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

    console.log({
      msg: "Processing user for updates",
      id,
      postcode,
      houseNumber,
      councilWebsite,
      hasStreet: !!street,
      hasCity: !!city,
      currentDueDate: binIsNextDueOnTimestamp?.toISOString(),
      timestamp: new Date().toISOString(),
    });

    try {
      const isMissingNextDueDate = !binIsNextDueOnTimestamp;
      const hasNextDueDatePassed =
        binIsNextDueOnTimestamp && hasDatePassed(binIsNextDueOnTimestamp);

      console.log({
        msg: "Checking due date status",
        id,
        isMissingNextDueDate,
        hasNextDueDatePassed,
        currentTime: new Date().toISOString(),
        dueDate: binIsNextDueOnTimestamp?.toISOString(),
      });

      if (isMissingNextDueDate || hasNextDueDatePassed || !nextMessageToSend) {
        console.log({
          msg: "Update needed",
          id,
          reason: {
            isMissingNextDueDate,
            hasNextDueDatePassed,
            missingMessage: !nextMessageToSend,
          },
          timestamp: new Date().toISOString(),
        });

        console.log({
          msg: "Launching browser",
          id,
          timestamp: new Date().toISOString(),
        });

        const browser = await chromium.launch({
          headless: false,
        });
        const page = await browser.newPage({});
        let nextDate;
        let message;

        try {
          console.log({
            msg: "Fetching collection schedule",
            id,
            postcode,
            houseNumber,
            councilWebsite,
            timestamp: new Date().toISOString(),
          });

          const result = await fetchBinCollectionSchedule({
            postcode,
            houseNumber: String(houseNumber),
            councilWebsite: councilWebsite as CouncilWebsites,
            city,
            street,
            page,
          });

          nextDate = result.nextDate;
          message = result.message;

          console.log({
            msg: "Fetch result",
            id,
            hasNextDate: !!nextDate,
            nextDate: nextDate?.toISOString(),
            hasMessage: !!message,
            messageLength: message?.length,
            timestamp: new Date().toISOString(),
          });

          if (!nextDate) {
            console.error({
              msg: "No next date found",
              id,
              timestamp: new Date().toISOString(),
            });
            continue;
          }

          console.log({
            msg: "Updating user record",
            id,
            nextDate: nextDate.toISOString(),
            messageLength: message?.length,
            timestamp: new Date().toISOString(),
          });

          await updateUserWithNextDueDateAndMessage({
            id,
            date: nextDate,
            message,
          });

          console.log({
            msg: "Successfully updated user",
            id,
            timestamp: new Date().toISOString(),
          });
        } catch (error) {
          await page.screenshot({
            path: `artifacts/error_screenshot_user_${id}.png`,
          });
          console.error({
            msg: "Failed to fetch or update collection schedule",
            id,
            error: error instanceof Error ? error.message : error,
            stack: error instanceof Error ? error.stack : undefined,
            timestamp: new Date().toISOString(),
          });
        } finally {
          console.log({
            msg: "Closing browser",
            id,
            timestamp: new Date().toISOString(),
          });
          await browser.close();
        }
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
