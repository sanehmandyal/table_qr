import { describe, it, expect, beforeAll, vi } from "vitest";
import crypto from "node:crypto";
import { requireHotelScope, requireRole, signSessionToken, verifySessionToken } from "../middleware/auth.js";
import { encryptSecret, decryptSecret } from "../utils/encryption.js";
import { calculateOrderTotals, isValidPhoneNumber } from "../utils/helpers.js";
import { generateTotpCode, generateTotpSecret, verifyTotpCode } from "../utils/totp.js";

beforeAll(() => {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
  process.env.APP_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
});

function mockRes() {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    return res;
  };
  return res;
}

describe("MERN Security & Multi-Tenant Isolation", () => {
  it("enforces hotelId scope from JWT user only, ignoring request body/params", () => {
    const req = {
      user: { userId: "u1", hotelId: "hotel-A", role: "hotel_manager", aal: "aal1" },
      body: { hotelId: "hotel-B" },
    };
    const res = mockRes();
    const next = vi.fn();

    requireHotelScope(req, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(req.hotelId).toBe("hotel-A");
    expect(req.hotelId).not.toBe("hotel-B");
  });

  it("blocks kitchen_staff from hotel_manager routes", () => {
    const req = { user: { userId: "u2", hotelId: "hotel-A", role: "kitchen_staff", aal: "aal1" } };
    const res = mockRes();
    const next = vi.fn();

    requireRole(["hotel_manager"])(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
  });

  it("blocks super_admin without AAL2 2FA", () => {
    const req = { user: { userId: "sa1", hotelId: null, role: "super_admin", aal: "aal1" } };
    const res = mockRes();
    const next = vi.fn();

    requireRole(["super_admin"])(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
  });

  it("signs & verifies JWT and TOTP 2FA codes", () => {
    const token = signSessionToken({ userId: "u1", hotelId: "hotel-A", role: "hotel_manager", aal: "aal1" });
    expect(verifySessionToken(token)?.hotelId).toBe("hotel-A");
    expect(verifySessionToken(token + "x")).toBeNull();

    const secret = generateTotpSecret();
    const code = generateTotpCode(secret);
    expect(verifyTotpCode(secret, code)).toBe(true);
    expect(verifyTotpCode(secret, "000000")).toBe(false);
  });

  it("encrypts/decrypts Razorpay keys and validates phone numbers & server pricing", () => {
    const enc = encryptSecret("rzp_secret_test");
    expect(decryptSecret(enc)).toBe("rzp_secret_test");
    expect(isValidPhoneNumber("9805720962")).toBe(true);
    expect(isValidPhoneNumber("9999999999")).toBe(false);

    const totals = calculateOrderTotals(
      [{ itemId: "1", itemName: "Tikka", basePricePaise: 20000, variantName: null, variantDeltaPaise: 0, addons: [], quantity: 2, notes: null }],
      5,
      0
    );
    expect(totals.subtotalPaise).toBe(40000);
    expect(totals.taxPaise).toBe(2000);
    expect(totals.totalPaise).toBe(42000);
  });
});
