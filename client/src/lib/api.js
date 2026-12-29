export const APP_NAME = "TableTap";

export const ORDER_STATUS_FLOW = ["received", "accepted", "preparing", "ready", "served"];

export function formatMoney(paise, currency = "INR") {
  const amount = (paise || 0) / 100;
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

export async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    credentials: "include",
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export function sanitizePhoneInput(raw) {
  let cleaned = String(raw || "").replace(/[^\d+\s-]/g, "");
  if (cleaned.includes("+")) {
    const hasPlus = cleaned.startsWith("+");
    cleaned = cleaned.replace(/\+/g, "");
    if (hasPlus) cleaned = "+" + cleaned;
  }
  let digits = 0;
  let out = "";
  for (const ch of cleaned) {
    if (/\d/.test(ch)) {
      if (digits >= 15) continue;
      digits++;
    }
    out += ch;
  }
  return out;
}

export function isValidPhoneNumber(raw) {
  const norm = String(raw || "").replace(/[\s\-()]/g, "").trim();
  if (!/^\+?[1-9]\d{9,14}$/.test(norm)) return false;
  const digits = norm.replace(/^\+/, "");
  return !/^(\d)\1+$/.test(digits);
}
