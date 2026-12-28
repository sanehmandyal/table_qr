export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "TableTap";

export const ORDER_STATUS_FLOW = [
  "received",
  "accepted",
  "preparing",
  "ready",
  "served",
] as const;

export type ActiveOrderStatus = (typeof ORDER_STATUS_FLOW)[number];

export const VALID_ORDER_TRANSITIONS: Record<string, string[]> = {
  received: ["accepted", "rejected", "cancelled"],
  accepted: ["preparing", "rejected", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["served"],
  served: [],
  rejected: [],
  cancelled: [],
};

export function formatMoney(paise: number, currency = "INR"): string {
  const amount = paise / 100;
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
