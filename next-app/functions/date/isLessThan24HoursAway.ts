import { addHours, isBefore } from "date-fns";

export function isLessThan24HoursAway(timestamp: Date) {
  const twentyFourHoursLater = addHours(new Date(), 24);
  return (
    isBefore(new Date(), timestamp) && isBefore(timestamp, twentyFourHoursLater)
  );
}
