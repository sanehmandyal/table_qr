import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, assertHotelOperational, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { verifySameOrigin } from "@/lib/security/csrf";
import { writeAuditLog } from "@/lib/audit";
import { optionalPhoneSchema } from "@/lib/security/phone";

const updateHotelSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  phone: optionalPhoneSchema,
  address: z.string().max(300).nullable().optional(),
  currency: z.enum(["INR", "USD", "EUR", "GBP", "AED"]).optional(),
  tax_percent: z.number().min(0).max(50).optional(),
  service_charge_percent: z.number().min(0).max(30).optional(),
  online_payment_enabled: z.boolean().optional(),
});

export async function GET() {
  try {
    const ctx = await requireRole(["hotel_manager", "kitchen_staff"]);
    const hotelId = ctx.staff.hotel_id!;

    const [hotelsCol, subsCol, plansCol] = await Promise.all([
      getCollection("hotels"),
      getCollection("hotel_subscriptions"),
      getCollection("subscription_plans"),
    ]);

    const [hotel, sub] = await Promise.all([
      hotelsCol.findOne({ id: hotelId }),
      subsCol.findOne({ hotel_id: hotelId }),
    ]);

    const plan = sub ? await plansCol.findOne({ id: sub.plan_id }) : null;

    return NextResponse.json({
      hotel,
      subscription: sub ? { ...sub, plan } : null,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load hotel" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    await assertHotelOperational(hotelId, "write");

    const body = await request.json().catch(() => null);
    const parsed = updateHotelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const hotelsCol = await getCollection("hotels");
    const updated = await hotelsCol.findOneAndUpdate(
      { id: hotelId },
      { $set: { ...parsed.data, updated_at: new Date().toISOString() } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return NextResponse.json({ error: "Failed to update hotel settings" }, { status: 500 });
    }

    await writeAuditLog({
      hotelId,
      actorUserId: ctx.userId,
      actorRole: ctx.staff.role,
      action: "hotel.settings_updated",
      targetType: "hotel",
      targetId: hotelId,
    });

    return NextResponse.json({ hotel: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
