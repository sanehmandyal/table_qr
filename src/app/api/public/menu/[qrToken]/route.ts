import { NextResponse } from "next/server";
import { getCollection } from "@/lib/db/mongo";
import { assertHotelOperational } from "@/lib/auth/session";

export async function GET(
  _request: Request,
  context: { params: Promise<{ qrToken: string }> }
) {
  const { qrToken } = await context.params;
  if (!qrToken || qrToken.length < 16) {
    return NextResponse.json({ error: "Invalid QR code" }, { status: 400 });
  }

  const tablesCol = await getCollection("dining_tables");
  const table = await tablesCol.findOne({ qr_token: qrToken });

  if (!table || !table.is_active) {
    return NextResponse.json({ error: "This table QR code is inactive or invalid." }, { status: 404 });
  }

  try {
    await assertHotelOperational(table.hotel_id, "write");
  } catch {
    return NextResponse.json(
      { error: "This restaurant is currently not accepting online orders." },
      { status: 403 }
    );
  }

  const [hotelsCol, sessionsCol, catCol, itemCol, varCol, addonCol, ordersCol, orderItemsCol] =
    await Promise.all([
      getCollection("hotels"),
      getCollection("table_sessions"),
      getCollection("menu_categories"),
      getCollection("menu_items"),
      getCollection("menu_variants"),
      getCollection("menu_addons"),
      getCollection("orders"),
      getCollection("order_items"),
    ]);

  const [hotel, session, categories, items, variants, addons] = await Promise.all([
    hotelsCol.findOne(
      { id: table.hotel_id },
      { projection: { id: 1, name: 1, currency: 1, tax_percent: 1, service_charge_percent: 1, online_payment_enabled: 1 } }
    ),
    sessionsCol.findOne({
      table_id: table.id,
      hotel_id: table.hotel_id,
      status: { $in: ["open", "bill_requested"] },
    }),
    catCol.find({ hotel_id: table.hotel_id, is_active: true }).sort({ sort_order: 1 }).toArray(),
    itemCol.find({ hotel_id: table.hotel_id }).sort({ sort_order: 1 }).toArray(),
    varCol.find({ hotel_id: table.hotel_id, is_available: true }).toArray(),
    addonCol.find({ hotel_id: table.hotel_id, is_available: true }).toArray(),
  ]);

  let sessionOrders: unknown[] = [];
  if (session) {
    const orders = await ordersCol
      .find({ session_id: session.id, hotel_id: table.hotel_id })
      .sort({ created_at: 1 })
      .toArray();
    const orderIds = orders.map((o) => o.id);
    const oItems = orderIds.length
      ? await orderItemsCol.find({ hotel_id: table.hotel_id, order_id: { $in: orderIds } }).toArray()
      : [];
    sessionOrders = orders.map((o) => ({
      ...o,
      items: oItems.filter((i) => i.order_id === o.id),
    }));
  }

  return NextResponse.json({
    hotel,
    table: { id: table.id, name: table.name },
    sessionOpen: Boolean(session),
    session: session ? { id: session.id, token: session.session_token, status: session.status } : null,
    categories,
    items: items.map((item) => ({
      ...item,
      variants: variants.filter((v) => v.item_id === item.id),
      addons: addons.filter((a) => a.item_id === item.id),
    })),
    orders: sessionOrders,
  });
}
