import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { requireRole, assertHotelOperational, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { verifySameOrigin } from "@/lib/security/csrf";
import { generateSecureToken } from "@/lib/security/tokens";

const sessionActionSchema = z.object({
  tableId: z.string().min(1),
  action: z.enum(["open", "close"]),
});

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager", "kitchen_staff"]);
    const hotelId = ctx.staff.hotel_id!;
    await assertHotelOperational(hotelId, "write");

    const body = await request.json().catch(() => null);
    const parsed = sessionActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid session action" }, { status: 400 });
    }

    const [tablesCol, sessionsCol] = await Promise.all([
      getCollection("dining_tables"),
      getCollection("table_sessions"),
    ]);

    const table = await tablesCol.findOne({ id: parsed.data.tableId, hotel_id: hotelId });
    if (!table) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    if (parsed.data.action === "open") {
      if (!table.is_active) {
        return NextResponse.json({ error: "Table is disabled." }, { status: 400 });
      }

      const existing = await sessionsCol.findOne({
        table_id: table.id,
        hotel_id: hotelId,
        status: { $in: ["open", "bill_requested"] },
      });

      if (existing) {
        return NextResponse.json({ session: existing });
      }

      const session = {
        id: crypto.randomUUID(),
        hotel_id: hotelId,
        table_id: table.id,
        session_token: generateSecureToken(24),
        status: "open",
        opened_by: ctx.userId,
        closed_by: null,
        opened_at: new Date().toISOString(),
        closed_at: null,
      };
      await sessionsCol.insertOne(session);
      return NextResponse.json({ session }, { status: 201 });
    }

    const closed = await sessionsCol.findOneAndUpdate(
      {
        table_id: table.id,
        hotel_id: hotelId,
        status: { $in: ["open", "bill_requested"] },
      },
      {
        $set: {
          status: "closed",
          closed_by: ctx.userId,
          closed_at: new Date().toISOString(),
        },
      },
      { returnDocument: "after" }
    );

    return NextResponse.json({ session: closed ?? null });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
