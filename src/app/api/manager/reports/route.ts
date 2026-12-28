import { NextResponse } from "next/server";
import { requireRole, assertHotelOperational, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";

function escapeCsv(val: string | number | null | undefined): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(request: Request) {
  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    await assertHotelOperational(hotelId, "read");

    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format");
    const days = Math.min(365, Math.max(1, Number(searchParams.get("days") || 30)));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const [ordersCol, itemsCol, tablesCol] = await Promise.all([
      getCollection("orders"),
      getCollection("order_items"),
      getCollection("dining_tables"),
    ]);

    const [allOrders, orderItems, tables] = await Promise.all([
      ordersCol.find({ hotel_id: hotelId, created_at: { $gte: since } }).sort({ created_at: -1 }).toArray(),
      itemsCol.find({ hotel_id: hotelId }).toArray(),
      tablesCol.find({ hotel_id: hotelId }).toArray(),
    ]);

    const tableMap = new Map(tables.map((t) => [t.id, t.name]));
    const validOrders = allOrders.filter((o) => !["rejected", "cancelled"].includes(o.status));
    const validOrderIds = new Set(validOrders.map((o) => o.id));

    const todayStr = new Date().toISOString().slice(0, 10);
    const monthStr = todayStr.slice(0, 7);

    let dailySalesPaise = 0;
    let monthlySalesPaise = 0;
    let totalSalesPaise = 0;

    for (const o of validOrders) {
      totalSalesPaise += o.total_paise;
      if (o.created_at.startsWith(todayStr)) dailySalesPaise += o.total_paise;
      if (o.created_at.startsWith(monthStr)) monthlySalesPaise += o.total_paise;
    }

    const itemAgg = new Map<string, { name: string; quantity: number; revenuePaise: number }>();
    for (const item of orderItems) {
      if (!validOrderIds.has(item.order_id)) continue;
      const cur = itemAgg.get(item.item_name) ?? { name: item.item_name, quantity: 0, revenuePaise: 0 };
      cur.quantity += item.quantity;
      cur.revenuePaise += item.line_total_paise;
      itemAgg.set(item.item_name, cur);
    }

    const topItems = [...itemAgg.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 10);

    if (format === "csv") {
      const header = [
        "Order Number",
        "Date",
        "Table",
        "Status",
        "Payment Method",
        "Payment Status",
        "Subtotal",
        "Tax",
        "Service Charge",
        "Total",
      ].join(",");

      const rows = allOrders.map((o) =>
        [
          escapeCsv(o.order_number),
          escapeCsv(o.created_at),
          escapeCsv(tableMap.get(o.table_id) ?? ""),
          escapeCsv(o.status),
          escapeCsv(o.payment_method),
          escapeCsv(o.payment_status),
          escapeCsv((o.subtotal_paise / 100).toFixed(2)),
          escapeCsv((o.tax_paise / 100).toFixed(2)),
          escapeCsv(((o.service_charge_paise || 0) / 100).toFixed(2)),
          escapeCsv((o.total_paise / 100).toFixed(2)),
        ].join(",")
      );

      return new NextResponse([header, ...rows].join("\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="orders-report-${todayStr}.csv"`,
        },
      });
    }

    return NextResponse.json({
      summary: { dailySalesPaise, monthlySalesPaise, totalSalesPaise, orderCount: validOrders.length },
      topItems,
      orders: allOrders.slice(0, 50),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load reports" }, { status: 500 });
  }
}
