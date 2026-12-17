import { addDaysIso } from "../schedules/recurrenceEngine";

export interface BinBadgeStyle {
  dotClass: string;
  pillClass: string;
}

export function getBinBadgeStyle(binType: string): BinBadgeStyle {
  const normalized = binType.toLowerCase();

  if (
    normalized.includes("food") ||
    normalized.includes("caddy") ||
    normalized.includes("organic") ||
    normalized.includes("brown") ||
    normalized.includes("compost")
  ) {
    return {
      dotClass: "bg-amber-500",
      pillClass: "border-amber-500/25 bg-amber-500/15 text-amber-300",
    };
  }

  if (normalized.includes("green") || normalized.includes("garden")) {
    return {
      dotClass: "bg-emerald-500",
      pillClass: "border-emerald-500/25 bg-emerald-500/15 text-emerald-300",
    };
  }

  if (normalized.includes("blue") || normalized.includes("recycl")) {
    return {
      dotClass: "bg-blue-500",
      pillClass: "border-blue-500/25 bg-blue-500/15 text-blue-300",
    };
  }

  if (
    normalized.includes("paper") ||
    normalized.includes("card") ||
    normalized.includes("purple")
  ) {
    return {
      dotClass: "bg-slate-200",
      pillClass: "border-slate-400/25 bg-slate-400/15 text-slate-200",
    };
  }

  return {
    dotClass: "bg-slate-400",
    pillClass: "border-slate-500/25 bg-slate-500/15 text-slate-300",
  };
}

export function getCollectionDayLabel(
  collectionDate: string,
  todayIso: string,
): "Today" | "Tomorrow" | "Next collection" {
  if (collectionDate === todayIso) {
    return "Today";
  }
  if (collectionDate === addDaysIso(todayIso, 1)) {
    return "Tomorrow";
  }
  return "Next collection";
}
