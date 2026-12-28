import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, assertHotelOperational, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { verifySameOrigin } from "@/lib/security/csrf";
import { VALID_ORDER_TRANSITIONS } from "@/lib/constants";
import { writeAuditLog } from "@/lib/audit";

const patchOrderSchema = z.object({
  status: z.enum(["accepted", "preparing", "ready", "served", "rejected", "cancelled"]).optional(),
  rejectionReason: z.string().max(250).optional(),
  paymentStatus: z.enum(["pending", "paid", "refunded"]).optional(),
  acknowledgeCallId: z.string().min(1).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager", "kitchen_staff"]);
    const hotelId = ctx.staff.hotel_id!;
    await assertHotelOperational(hotelId, "write");

    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = patchOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order update" }, { status: 400 });
    }

    if (parsed.data.acknowledgeCallId) {
      const callsCol = await getCollection("waiter_calls");
      await callsCol.updateOne(
        { id: parsed.data.acknowledgeCallId, hotel_id: hotelId },
        { $set: { status: "acknowledged" } }
      );
      return NextResponse.json({ ok: true });
    }

    const ordersCol = await getCollection("orders");
    const existing = await ordersCol.findOne({ id, hotel_id: hotelId });

    if (!existing) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (parsed.data.status) {
      const allowed = VALID_ORDER_TRANSITIONS[existing.status] ?? [];
      if (!allowed.includes(parsed.data.status)) {
        return NextResponse.json(
          { error: `Cannot change status from ${existing.status} to ${parsed.data.status}` },
          { status: 400 }
        );
      }
      if (parsed.data.status === "rejected" && ctx.staff.role !== "hotel_manager") {
        return NextResponse.json({ error: "Only Hotel Manager can reject orders." }, { status: 403 });
      }
      if (parsed.data.status === "rejected" && !parsed.data.rejectionReason?.trim()) {
        return NextResponse.json({ error: "Rejection reason is required." }, { status: 400 });
      }
      updates.status = parsed.data.status;
      if (parsed.data.rejectionReason) {
        updates.rejection_reason = parsed.data.rejectionReason.trim();
      }
    }

    if (parsed.data.paymentStatus) {
      if (ctx.staff.role !== "hotel_manager") {
        return NextResponse.json({ error: "Only Hotel Manager can update payment status." }, { status: 403 });
      }
      updates.payment_status = parsed.data.paymentStatus;
    }

    const updated = await ordersCol.findOneAndUpdate(
      { id, hotel_id: hotelId },
      { $set: updates },
      { returnDocument: "after" }
    );

    if (parsed.data.status === "rejected") {
      await writeAuditLog({
        hotelId,
        actorUserId: ctx.userId,
        actorRole: ctx.staff.role,
        action: "order.rejected",
        targetType: "order",
        targetId: id,
        metadata: { reason: parsed.data.rejectionReason },
      });
    }

    return NextResponse.json({ order: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
