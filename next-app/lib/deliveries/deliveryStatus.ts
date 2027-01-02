export type DeliveryStatus = "delivered" | "not_delivered" | "pending";

const NOT_DELIVERED = ["undelivered", "not delivered", "expired", "rejected"];

/** Turns VoodooSMS wording into ours. Anything unknown stays pending. */
export function toDeliveryStatus(raw: unknown): DeliveryStatus {
  const status = String(raw ?? "")
    .toLowerCase()
    .replace(/[\s_-]+/g, " ")
    .trim();
  if (status === "delivered") return "delivered";
  return NOT_DELIVERED.includes(status) ? "not_delivered" : "pending";
}

/** How /admin shows a text. */
export function deliveryLabel(
  status: string,
  deliveryStatus: string | null
): { label: string; tone: "good" | "bad" | "neutral" } {
  if (deliveryStatus === "delivered") return { label: "delivered", tone: "good" };
  if (deliveryStatus === "not_delivered") {
    return { label: "not delivered", tone: "bad" };
  }
  if (status === "failed") return { label: "failed", tone: "bad" };
  return { label: status, tone: "neutral" };
}
