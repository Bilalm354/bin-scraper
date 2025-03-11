import { isBefore } from "date-fns";

export function hasDatePassed(date: Date) {
  return isBefore(date, new Date());
}
