import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { verifySameOrigin } from "@/lib/security/csrf";
import { writeAuditLog } from "@/lib/audit";

const updateHotelStatusSchema = z.object({
  hotelId: z.string().min(1),
  status: z.enum(["pending", "active", "suspended"]),
});

export async function GET() {
  try {
    await requireRole(["super_admin"]);
    const [hotelsCol, plansCol, subsCol, ordersCol, auditsCol] = await Promise.all([
      getCollection("hotels"),
      getCollection("subscription_plans"),
      getCollection("hotel_subscriptions"),
      getCollection("orders"),
      getCollection("audit_logs"),
    ]);

    const [hotels, plans, subs, totalOrders, audits] = await Promise.all([
      hotelsCol.find({}).sort({ created_at: -1 }).toArray(),
      plansCol.find({}).sort({ price_monthly_paise: 1 }).toArray(),
      subsCol.find({}).toArray(),
      ordersCol.countDocuments({}),
      auditsCol.find({}).sort({ created_at: -1 }).limit(30).toArray(),
    ]);

    const planMap = new Map(plans.map((p) => [p.id, p]));
    const subMap = new Map(
      subs.map((s) => [s.hotel_id, { ...s, plan: planMap.get(s.plan_id) ?? null }])
    );

    return NextResponse.json({
      hotels: hotels.map((h) => ({ ...h, subscription: subMap.get(h.id) ?? null })),
      plans,
      stats: {
        totalHotels: hotels.length,
        activeHotels: hotels.filter((h) => h.status === "active").length,
        totalOrders,
      },
      audits,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load admin console" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = updateHotelStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const hotelsCol = await getCollection("hotels");
    const result = await hotelsCol.findOneAndUpdate(
      { id: parsed.data.hotelId },
      { $set: { status: parsed.data.status, updated_at: new Date().toISOString() } },
      { returnDocument: "after" }
    );

    if (!result) {
      return NextResponse.json({ error: "Hotel not found" }, { status: 404 });
    }

    await writeAuditLog({
      hotelId: result.id,
      actorUserId: ctx.userId,
      actorRole: "super_admin",
      action: `hotel.status_${parsed.data.status}`,
      targetType: "hotel",
      targetId: result.id,
    });

    return NextResponse.json({ hotel: result });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
