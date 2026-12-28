import { NextResponse } from "next/server";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireRole, assertHotelOperational, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { verifySameOrigin } from "@/lib/security/csrf";
import { writeAuditLog } from "@/lib/audit";

const createStaffSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  role: z.enum(["hotel_manager", "kitchen_staff"]),
});

export async function GET() {
  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    const staffCol = await getCollection("hotel_staff");

    const staff = await staffCol
      .find({ hotel_id: hotelId }, { projection: { password_hash: 0 } })
      .sort({ created_at: 1 })
      .toArray();

    return NextResponse.json({ staff });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load staff" }, { status: 500 });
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
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid staff data" },
        { status: 400 }
      );
    }

    const staffCol = await getCollection("hotel_staff");
    const count = await staffCol.countDocuments({ hotel_id: hotelId, is_active: true });

    if (count >= op.maxStaff) {
      return NextResponse.json(
        { error: `Plan limit reached (${op.maxStaff} active staff). Upgrade your plan to add more.` },
        { status: 403 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const existing = await staffCol.findOne({ email });
    if (existing) {
      return NextResponse.json({ error: "Email already in use." }, { status: 400 });
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const member = {
      id,
      user_id: id,
      hotel_id: hotelId,
      role: parsed.data.role,
      full_name: parsed.data.fullName.trim(),
      email,
      password_hash: passwordHash,
      is_active: true,
      created_at: new Date().toISOString(),
    };

    await staffCol.insertOne(member);

    await writeAuditLog({
      hotelId,
      actorUserId: ctx.userId,
      actorRole: ctx.staff.role,
      action: "staff.created",
      targetType: "hotel_staff",
      targetId: id,
      metadata: { role: parsed.data.role, email },
    });

    const { password_hash: _, ...safeMember } = member;
    return NextResponse.json({ member: safeMember }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    const { searchParams } = new URL(request.url);
    const staffId = searchParams.get("id");
    if (!staffId) {
      return NextResponse.json({ error: "Missing staff id" }, { status: 400 });
    }

    const staffCol = await getCollection("hotel_staff");
    const target = await staffCol.findOne({ id: staffId, hotel_id: hotelId });
    if (!target) {
      return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
    }
    if (target.id === ctx.userId) {
      return NextResponse.json({ error: "You cannot remove yourself." }, { status: 400 });
    }

    await staffCol.updateOne({ id: staffId, hotel_id: hotelId }, { $set: { is_active: false } });

    await writeAuditLog({
      hotelId,
      actorUserId: ctx.userId,
      actorRole: ctx.staff.role,
      action: "staff.deactivated",
      targetType: "hotel_staff",
      targetId: staffId,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
