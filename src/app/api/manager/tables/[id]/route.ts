import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, assertHotelOperational, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { verifySameOrigin } from "@/lib/security/csrf";
import { generateSecureToken } from "@/lib/security/tokens";
import { writeAuditLog } from "@/lib/audit";

const patchTableSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  is_active: z.boolean().optional(),
  regenerateQr: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    await assertHotelOperational(hotelId, "write");

    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = patchTableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim();
    if (parsed.data.is_active !== undefined) updates.is_active = parsed.data.is_active;
    if (parsed.data.regenerateQr) updates.qr_token = generateSecureToken(24);

    const tablesCol = await getCollection("dining_tables");
    const table = await tablesCol.findOneAndUpdate(
      { id, hotel_id: hotelId },
      { $set: updates },
      { returnDocument: "after" }
    );

    if (!table) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    if (parsed.data.regenerateQr) {
      await writeAuditLog({
        hotelId,
        actorUserId: ctx.userId,
        actorRole: ctx.staff.role,
        action: "table.qr_regenerated",
        targetType: "dining_table",
        targetId: id,
      });
    }

    return NextResponse.json({ table });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    await assertHotelOperational(hotelId, "write");

    const { id } = await context.params;
    const [tablesCol, ordersCol] = await Promise.all([
      getCollection("dining_tables"),
      getCollection("orders"),
    ]);

    const hasOrders = await ordersCol.findOne({ table_id: id, hotel_id: hotelId });
    if (hasOrders) {
      return NextResponse.json(
        { error: "Cannot delete table with existing orders; disable it instead." },
        { status: 400 }
      );
    }

    await tablesCol.deleteOne({ id, hotel_id: hotelId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
