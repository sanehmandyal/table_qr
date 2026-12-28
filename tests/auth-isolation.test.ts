import { describe, it, expect, beforeAll } from "vitest";
import { signSessionToken, verifySessionToken } from "@/lib/auth/jwt";
import { generateTotpSecret, generateTotpCode, verifyTotpCode } from "@/lib/security/totp";

beforeAll(() => {
  process.env.SESSION_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
});

describe("Phase 2: JWT Sessions & Super Admin TOTP 2FA", () => {
  it("signs and verifies hotel-scoped JWT session tokens", async () => {
    const token = await signSessionToken({
      userId: "user-1",
      hotelId: "hotel-a",
      role: "hotel_manager",
      email: "mgr@hotela.com",
      aal: "aal1",
    });

    const verified = await verifySessionToken(token);
    expect(verified).toMatchObject({
      userId: "user-1",
      hotelId: "hotel-a",
      role: "hotel_manager",
      aal: "aal1",
    });
  });

  it("rejects tampered JWT tokens", async () => {
    const token = await signSessionToken({
      userId: "user-1",
      hotelId: "hotel-a",
      role: "hotel_manager",
      email: "mgr@hotela.com",
      aal: "aal1",
    });
    const tampered = token.slice(0, -4) + "xxxx";
    expect(await verifySessionToken(tampered)).toBeNull();
  });

  it("generates and verifies RFC 6238 TOTP 2FA codes for Super Admin", () => {
    const secret = generateTotpSecret();
    const code = generateTotpCode(secret);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code)).toBe(true);
    expect(verifyTotpCode(secret, "000000")).toBe(false);
  });
});
