import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@/lib/types";

export const SESSION_COOKIE_NAME = "tabletap_session";

export interface SessionPayload {
  userId: string;
  hotelId: string | null;
  role: UserRole;
  email: string;
  aal: "aal1" | "aal2";
}

function getSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET || process.env.APP_ENCRYPTION_KEY;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET or APP_ENCRYPTION_KEY must be set (min 32 chars).");
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.userId || !payload.role) return null;
    return {
      userId: String(payload.userId),
      hotelId: payload.hotelId ? String(payload.hotelId) : null,
      role: payload.role as UserRole,
      email: String(payload.email || ""),
      aal: payload.aal === "aal2" ? "aal2" : "aal1",
    };
  } catch {
    return null;
  }
}
