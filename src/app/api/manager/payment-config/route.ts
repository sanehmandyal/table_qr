import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, assertHotelOperational, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { encryptSecret, maskKeyId } from "@/lib/security/encryption";
import { verifySameOrigin } from "@/lib/security/csrf";
import { writeAuditLog } from "@/lib/audit";

const saveConfigSchema = z.object({
  razorpayKeyId: z.string().min(8).max(120),
  razorpayKeySecret: z.string().min(8).max(200),
  razorpayWebhookSecret: z.string().max(200).optional().or(z.literal("")),
});

export async function GET() {
  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    const col = await getCollection("hotel_payment_configs");
    const data = await col.findOne(
      { hotel_id: hotelId },
      { projection: { razorpay_key_id: 1, updated_at: 1 } }
    );

    return NextResponse.json({
      configured: Boolean(data),
      maskedKeyId: data ? maskKeyId(data.razorpay_key_id) : null,
      updatedAt: data?.updated_at ?? null,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load payment config" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    await assertHotelOperational(hotelId, "write");

    const body = await request.json().catch(() => null);
    const parsed = saveConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid Razorpay key format" }, { status: 400 });
    }

    const keySecretEnc = encryptSecret(parsed.data.razorpayKeySecret.trim());
    const webhookSecretEnc = parsed.data.razorpayWebhookSecret?.trim()
      ? encryptSecret(parsed.data.razorpayWebhookSecret.trim())
      : null;

    const col = await getCollection("hotel_payment_configs");
    await col.updateOne(
      { hotel_id: hotelId },
      {
        $set: {
          hotel_id: hotelId,
          razorpay_key_id: parsed.data.razorpayKeyId.trim(),
          razorpay_key_secret_enc: keySecretEnc,
          razorpay_webhook_secret_enc: webhookSecretEnc,
          updated_at: new Date().toISOString(),
        },
      },
      { upsert: true }
    );

    await writeAuditLog({
      hotelId,
      actorUserId: ctx.userId,
      actorRole: ctx.staff.role,
      action: "payment_keys.updated",
      targetType: "hotel_payment_configs",
      targetId: hotelId,
    });

    return NextResponse.json({
      ok: true,
      maskedKeyId: maskKeyId(parsed.data.razorpayKeyId.trim()),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
