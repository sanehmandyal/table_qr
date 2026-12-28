import { describe, it, expect, beforeAll } from "vitest";
import crypto from "node:crypto";
import { encryptSecret, decryptSecret, maskKeyId } from "@/lib/security/encryption";
import { generateSecureToken } from "@/lib/security/tokens";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { verifyRazorpaySignature } from "@/lib/payments/razorpay";

beforeAll(() => {
  process.env.APP_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
});

describe("Security: Encryption, Tokens, Rate Limiting & Razorpay HMAC", () => {
  it("encrypts and decrypts hotel Razorpay secrets with AES-256-GCM", () => {
    const secret = "rzp_live_super_secret_987654321";
    const encrypted = encryptSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(secret);
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptSecret("rzp_secret_abc");
    const parts = encrypted.split(":");
    parts[2] = "ff" + parts[2].slice(2);
    expect(() => decryptSecret(parts.join(":"))).toThrow();
  });

  it("masks Razorpay key IDs safely", () => {
    expect(maskKeyId("rzp_live_1234567890abcd")).toBe("rzp_li...abcd");
  });

  it("generates unguessable, unique QR/session tokens", () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateSecureToken(24)));
    expect(tokens.size).toBe(100);
    for (const t of tokens) {
      expect(t.length).toBeGreaterThanOrEqual(32);
    }
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test:${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("verifies valid Razorpay HMAC-SHA256 signatures and rejects tampered ones", () => {
    const secret = "whsec_test_12345";
    const payload = "order_123|pay_456";
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");

    expect(verifyRazorpaySignature(payload, sig, secret)).toBe(true);
    expect(verifyRazorpaySignature("order_123|pay_tampered", sig, secret)).toBe(false);
  });
});
