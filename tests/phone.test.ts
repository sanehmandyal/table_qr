import { describe, it, expect } from "vitest";
import { isValidPhoneNumber, sanitizePhoneInput } from "@/lib/security/phone";

describe("Phone Number Validation", () => {
  it("accepts valid 10-digit and E.164 international phone numbers", () => {
    expect(isValidPhoneNumber("9876543210")).toBe(true);
    expect(isValidPhoneNumber("+91 98765 43210")).toBe(true);
    expect(isValidPhoneNumber("+1-415-555-2671")).toBe(true);
  });

  it("rejects too-long, too-short, alphabetic, and repeated-digit dummy numbers", () => {
    expect(isValidPhoneNumber("9999999999999999999999")).toBe(false);
    expect(isValidPhoneNumber("9999999999")).toBe(false);
    expect(isValidPhoneNumber("0000000000")).toBe(false);
    expect(isValidPhoneNumber("12345")).toBe(false);
    expect(isValidPhoneNumber("98765abcde")).toBe(false);
  });

  it("sanitizes live input to at most 15 digits and strips invalid characters", () => {
    expect(sanitizePhoneInput("+91 98765-43210abc")).toBe("+91 98765-43210");
    expect(sanitizePhoneInput("99999999999999999999")).toBe("999999999999999");
  });
});
