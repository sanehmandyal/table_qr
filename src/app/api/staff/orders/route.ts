import { NextResponse } from "next/server";
import { requireRole, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";

export async function GET(request: Request) {
  try {
    const ctx = await requireRole(["hotel_manager", "kitchen_staff"]);
    const hotelId = ctx.staff.hotel_id!;
    const { searchParams } = new URL(request.url);
    const since = searchParams.get("since");

    const [ordersCol, itemsCol, tablesCol, callsCol] = await Promise.all([
      getCollection("orders"),
      getCollection("order_items"),
      getCollection("dining_tables"),
      getCollection("waiter_calls"),
    ]);

    const orderFilter: Record<string, unknown> = { hotel_id: hotelId };
    if (since) orderFilter.updated_at = { $gte: since };

    const [orders, tables, calls] = await Promise.all([
      ordersCol.find(orderFilter).sort({ created_at: -1 }).limit(100).toArray(),
      tablesCol.find({ hotel_id: hotelId }).toArray(),
      callsCol.find({ hotel_id: hotelId, status: "open" }).sort({ created_at: -1 }).toArray(),
    ]);

    const orderIds = orders.map((o) => o.id);
    const allItems = orderIds.length
      ? await itemsCol.find({ hotel_id: hotelId, order_id: { $in: orderIds } }).toArray()
      : [];

    const tableMap = new Map(tables.map((t) => [t.id, { name: t.name }]));

    const enrichedOrders = orders.map((o) => ({
      ...o,
      table: tableMap.get(o.table_id) ?? { name: "Table" },
      items: allItems.filter((i) => i.order_id === o.id),
    }));

    const enrichedCalls = calls.map((c) => ({
      ...c,
      table: tableMap.get(c.table_id) ?? { name: "Table" },
    }));

    return NextResponse.json({
      orders: enrichedOrders,
      waiterCalls: enrichedCalls,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load orders" }, { status: 500 });
  }
}
