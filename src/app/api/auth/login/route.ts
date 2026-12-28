import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { getCollection, isMongoConfigured } from "@/lib/db/mongo";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/jwt";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { verifySameOrigin } from "@/lib/security/csrf";
import { writeAuditLog } from "@/lib/audit";
import type { UserRole } from "@/lib/types";

const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(6).max(128),
});

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const limit = checkRateLimit(`login:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Try again in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid email or password format." }, { status: 400 });
  }

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database not configured. Please add your MONGODB_URI to .env.local." },
      { status: 503 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const staffCol = await getCollection<{
    id: string;
    hotel_id: string | null;
    role: UserRole;
    email: string;
    password_hash: string;
    is_active: boolean;
  }>("hotel_staff");

  const staff = await staffCol.findOne({ email });
  if (!staff || !staff.password_hash) {
    await writeAuditLog({ action: "auth.login_failed", metadata: { email }, ipAddress: ip });
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  const ok = await bcrypt.compare(parsed.data.password, staff.password_hash);
  if (!ok) {
    await writeAuditLog({ action: "auth.login_failed", metadata: { email }, ipAddress: ip });
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  if (!staff.is_active) {
    return NextResponse.json({ error: "Account is inactive." }, { status: 403 });
  }

  const token = await signSessionToken({
    userId: staff.id,
    hotelId: staff.hotel_id,
    role: staff.role,
    email: staff.email,
    aal: "aal1",
  });

  await writeAuditLog({
    hotelId: staff.hotel_id,
    actorUserId: staff.id,
    actorRole: staff.role,
    action: "auth.login_success",
    ipAddress: ip,
  });

  let redirectTo = "/dashboard";
  if (staff.role === "kitchen_staff") redirectTo = "/kitchen";
  if (staff.role === "super_admin") redirectTo = "/admin/mfa";

  const response = NextResponse.json({
    role: staff.role,
    requiresMfa: staff.role === "super_admin",
    redirectTo,
  });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return response;
}
