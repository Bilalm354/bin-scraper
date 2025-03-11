// TODO

// TODO: see how long this take to run
// TODO: add monitoring
// TODO: optimization : if people have the same postcode then don't run multiple web scrapes
// TODO: retry github action on failure
// runs on cron every day - 7pm

// check each user for if their next bin day has passed
function main() {
  console.timeLog("Running new main");

  const users: unknown[] = []; // select * from users;
  for (const user of users) {
    console.log({ user });
    // TODO: notify if due date is less than 24 hours
    // TODO:
    // if (user.nextBinDay <= 1 day away && user.messageSentOnThisDate !<= today) {
    //     sendMessageToUser
    //     saveToTableThatMessageSentOnThisDate
    //     updaateNextBinDay
    // }
    // else {
    //     do nothing
    // }
  }
}

main();

// }
