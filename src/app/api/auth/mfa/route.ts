import { NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { requireRole, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/jwt";
import { encryptSecret, decryptSecret } from "@/lib/security/encryption";
import { buildTotpUri, generateTotpSecret, verifyTotpCode } from "@/lib/security/totp";

export async function GET() {
  try {
    const ctx = await requireRole(["super_admin"], { allowAal1ForSetup: true });
    const staffCol = await getCollection<{ id: string; mfa_secret_enc?: string | null }>("hotel_staff");
    const staff = await staffCol.findOne({ id: ctx.userId });

    if (staff?.mfa_secret_enc) {
      return NextResponse.json({ enrolled: true, qrDataUrl: null });
    }

    const secret = generateTotpSecret();
    await staffCol.updateOne(
      { id: ctx.userId },
      { $set: { mfa_pending_secret_enc: encryptSecret(secret) } }
    );

    const uri = buildTotpUri(secret, ctx.email);
    const qrDataUrl = await QRCode.toDataURL(uri, { width: 240 });
    return NextResponse.json({ enrolled: false, qrDataUrl });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to initialize 2FA" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole(["super_admin"], { allowAal1ForSetup: true });
    const body = await request.json().catch(() => null);
    const parsed = z.object({ code: z.string().regex(/^\d{6}$/) }).safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a 6-digit code." }, { status: 400 });
    }

    const staffCol = await getCollection<{
      id: string;
      mfa_secret_enc?: string | null;
      mfa_pending_secret_enc?: string | null;
    }>("hotel_staff");
    const staff = await staffCol.findOne({ id: ctx.userId });

    const enc = staff?.mfa_secret_enc || staff?.mfa_pending_secret_enc;
    if (!enc) {
      return NextResponse.json({ error: "2FA setup not initialized." }, { status: 400 });
    }

    const secret = decryptSecret(enc);
    if (!verifyTotpCode(secret, parsed.data.code)) {
      return NextResponse.json({ error: "Invalid 6-digit code." }, { status: 401 });
    }

    if (!staff?.mfa_secret_enc && staff?.mfa_pending_secret_enc) {
      await staffCol.updateOne(
        { id: ctx.userId },
        {
          $set: { mfa_secret_enc: staff.mfa_pending_secret_enc },
          $unset: { mfa_pending_secret_enc: "" },
        }
      );
    }

    const upgradedToken = await signSessionToken({
      userId: ctx.userId,
      hotelId: null,
      role: "super_admin",
      email: ctx.email,
      aal: "aal2",
    });

    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, upgradedToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Verification failed" }, { status: 500 });
  }
}
