import { z } from "zod";

/**
 * Normalizes a phone string by removing spaces, hyphens, and parentheses.
 */
export function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-()]/g, "").trim();
}

/**
 * Validates that a phone number is a realistic 10-15 digit number (E.164 style)
 * and not a dummy repeated-digit sequence like 9999999999.
 */
export function isValidPhoneNumber(raw: string): boolean {
  const normalized = normalizePhone(raw);
  if (!/^\+?[1-9]\d{9,14}$/.test(normalized)) {
    return false;
  }
  const digitsOnly = normalized.replace(/^\+/, "");
  // Reject all-same-digit numbers (e.g. 9999999999, 0000000000)
  if (/^(\d)\1+$/.test(digitsOnly)) {
    return false;
  }
  return true;
}

/**
 * Sanitizes live input in a <input type="tel"> field:
 * allows optional leading '+' and up to 15 digits (plus spaces/hyphens).
 */
export function sanitizePhoneInput(raw: string): string {
  let cleaned = raw.replace(/[^\d+\s-]/g, "");
  // Only allow '+' at the very start
  if (cleaned.includes("+")) {
    const hasLeadingPlus = cleaned.startsWith("+");
    cleaned = cleaned.replace(/\+/g, "");
    if (hasLeadingPlus) cleaned = "+" + cleaned;
  }
  // Cap total digits to 15
  let digits = 0;
  let result = "";
  for (const ch of cleaned) {
    if (/\d/.test(ch)) {
      if (digits >= 15) continue;
      digits++;
    }
    result += ch;
  }
  return result;
}

export const optionalPhoneSchema = z
  .string()
  .max(20)
  .transform((v) => v.trim())
  .refine((v) => v === "" || isValidPhoneNumber(v), {
    message: "Enter a valid 10 to 15 digit phone number.",
  })
  .optional()
  .nullable();
