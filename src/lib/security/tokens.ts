import crypto from "node:crypto";

/**
 * Generates a cryptographically strong, URL-safe random token.
 * 24 bytes => 32 base64url chars (192 bits of entropy).
 */
export function generateSecureToken(byteLength = 24): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}
