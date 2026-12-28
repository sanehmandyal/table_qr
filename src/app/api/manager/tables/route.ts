import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { requireRole, assertHotelOperational, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { verifySameOrigin } from "@/lib/security/csrf";
import { generateSecureToken } from "@/lib/security/tokens";

const createTableSchema = z.object({
  name: z.string().min(1).max(60),
});

export async function GET() {
  try {
    const ctx = await requireRole(["hotel_manager", "kitchen_staff"]);
    const hotelId = ctx.staff.hotel_id!;

    const [tablesCol, sessionsCol] = await Promise.all([
      getCollection("dining_tables"),
      getCollection("table_sessions"),
    ]);

    const [tables, activeSessions] = await Promise.all([
      tablesCol.find({ hotel_id: hotelId }).sort({ created_at: 1 }).toArray(),
      sessionsCol.find({ hotel_id: hotelId, status: { $in: ["open", "bill_requested"] } }).toArray(),
    ]);

    const sessionMap = new Map(activeSessions.map((s) => [s.table_id, s]));
    const enriched = tables.map((t) => ({
      ...t,
      active_session: sessionMap.get(t.id) ?? null,
    }));

    return NextResponse.json({ tables: enriched });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load tables" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    const op = await assertHotelOperational(hotelId, "write");

    const body = await request.json().catch(() => null);
    const parsed = createTableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid table name" }, { status: 400 });
    }

    const tablesCol = await getCollection("dining_tables");
    const count = await tablesCol.countDocuments({ hotel_id: hotelId });

    if (count >= op.maxTables) {
      return NextResponse.json(
        { error: `Plan limit reached (${op.maxTables} tables). Upgrade your plan to add more.` },
        { status: 403 }
      );
    }

    const table = {
      id: crypto.randomUUID(),
      hotel_id: hotelId,
      name: parsed.data.name.trim(),
      qr_token: generateSecureToken(24),
      is_active: true,
      created_at: new Date().toISOString(),
    };

    try {
      await tablesCol.insertOne(table);
    } catch {
      return NextResponse.json({ error: "Table name already exists." }, { status: 400 });
    }

    return NextResponse.json({ table }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
