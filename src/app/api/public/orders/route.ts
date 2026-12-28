import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCollection, nextHotelOrderNumber } from "@/lib/db/mongo";
import { assertHotelOperational } from "@/lib/auth/session";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { verifySameOrigin } from "@/lib/security/csrf";
import { calculateOrderTotals, type PricedLineInput } from "@/lib/orders/pricing";

const placeOrderSchema = z.object({
  qrToken: z.string().min(16).max(128),
  sessionToken: z.string().min(16).max(128),
  paymentMethod: z.enum(["counter", "razorpay"]).default("counter"),
  customerNotes: z.string().max(300).optional(),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        variantId: z.string().nullable().optional(),
        addonIds: z.array(z.string()).max(15).optional(),
        quantity: z.number().int().min(1).max(50),
        notes: z.string().max(200).optional(),
      })
    )
    .min(1)
    .max(50),
});

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const body = await request.json().catch(() => null);
  const parsed = placeOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid order data." },
      { status: 400 }
    );
  }

  const limit = checkRateLimit(`order:${ip}:${parsed.data.qrToken}`, 15, 5 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many orders. Please wait ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const [tablesCol, sessionsCol, hotelsCol, itemCol, varCol, addonCol, ordersCol, orderItemsCol] =
    await Promise.all([
      getCollection("dining_tables"),
      getCollection("table_sessions"),
      getCollection("hotels"),
      getCollection("menu_items"),
      getCollection("menu_variants"),
      getCollection("menu_addons"),
      getCollection("orders"),
      getCollection("order_items"),
    ]);

  const table = await tablesCol.findOne({ qr_token: parsed.data.qrToken });
  if (!table || !table.is_active) {
    return NextResponse.json({ error: "Invalid or disabled table QR code." }, { status: 404 });
  }

  try {
    await assertHotelOperational(table.hotel_id, "write");
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Restaurant unavailable." },
      { status: 403 }
    );
  }

  const session = await sessionsCol.findOne({
    table_id: table.id,
    hotel_id: table.hotel_id,
    session_token: parsed.data.sessionToken,
    status: { $in: ["open", "bill_requested"] },
  });

  if (!session) {
    return NextResponse.json(
      { error: "Table session is closed. Ask staff to open your table first." },
      { status: 403 }
    );
  }

  const hotel = await hotelsCol.findOne({ id: table.hotel_id });
  if (!hotel) {
    return NextResponse.json({ error: "Hotel not found" }, { status: 404 });
  }

  if (parsed.data.paymentMethod === "razorpay" && !hotel.online_payment_enabled) {
    return NextResponse.json({ error: "Online payment is not enabled for this hotel." }, { status: 400 });
  }

  const itemIds = [...new Set(parsed.data.items.map((i) => i.itemId))];
  const [dbItems, dbVariants, dbAddons] = await Promise.all([
    itemCol.find({ hotel_id: table.hotel_id, id: { $in: itemIds } }).toArray(),
    varCol.find({ hotel_id: table.hotel_id, item_id: { $in: itemIds } }).toArray(),
    addonCol.find({ hotel_id: table.hotel_id, item_id: { $in: itemIds } }).toArray(),
  ]);

  const itemMap = new Map(dbItems.map((i) => [i.id, i]));
  const variantMap = new Map(dbVariants.map((v) => [v.id, v]));
  const addonMap = new Map(dbAddons.map((a) => [a.id, a]));

  const pricedInputs: PricedLineInput[] = [];
  for (const reqItem of parsed.data.items) {
    const dbItem = itemMap.get(reqItem.itemId);
    if (!dbItem) {
      return NextResponse.json({ error: "Menu item not found for this hotel." }, { status: 400 });
    }
    if (!dbItem.is_available) {
      return NextResponse.json({ error: `${dbItem.name} is currently out of stock.` }, { status: 400 });
    }

    let variantName: string | null = null;
    let variantDeltaPaise = 0;
    if (reqItem.variantId) {
      const dbVariant = variantMap.get(reqItem.variantId);
      if (!dbVariant || dbVariant.item_id !== dbItem.id || !dbVariant.is_available) {
        return NextResponse.json({ error: `Invalid variant for ${dbItem.name}.` }, { status: 400 });
      }
      variantName = dbVariant.name;
      variantDeltaPaise = dbVariant.price_delta_paise;
    }

    const addons: Array<{ id: string; name: string; pricePaise: number }> = [];
    for (const addonId of reqItem.addonIds ?? []) {
      const dbAddon = addonMap.get(addonId);
      if (!dbAddon || dbAddon.item_id !== dbItem.id || !dbAddon.is_available) {
        return NextResponse.json({ error: `Invalid add-on for ${dbItem.name}.` }, { status: 400 });
      }
      addons.push({ id: dbAddon.id, name: dbAddon.name, pricePaise: dbAddon.price_paise });
    }

    pricedInputs.push({
      itemId: dbItem.id,
      itemName: dbItem.name,
      basePricePaise: dbItem.base_price_paise,
      variantName,
      variantDeltaPaise,
      addons,
      quantity: reqItem.quantity,
      notes: reqItem.notes?.trim() || null,
    });
  }

  const computed = calculateOrderTotals(
    pricedInputs,
    Number(hotel.tax_percent || 0),
    Number(hotel.service_charge_percent || 0)
  );

  const orderId = crypto.randomUUID();
  const orderNumber = await nextHotelOrderNumber(table.hotel_id);
  const now = new Date().toISOString();

  const order = {
    id: orderId,
    hotel_id: table.hotel_id,
    table_id: table.id,
    session_id: session.id,
    order_number: orderNumber,
    status: "received",
    rejection_reason: null,
    subtotal_paise: computed.subtotalPaise,
    tax_paise: computed.taxPaise,
    service_charge_paise: computed.serviceChargePaise,
    total_paise: computed.totalPaise,
    payment_method: parsed.data.paymentMethod,
    payment_status: "pending",
    customer_notes: parsed.data.customerNotes?.trim() || null,
    created_at: now,
    updated_at: now,
  };

  await ordersCol.insertOne(order);
  await orderItemsCol.insertMany(
    computed.lines.map((line) => ({
      id: crypto.randomUUID(),
      hotel_id: table.hotel_id,
      order_id: orderId,
      ...line,
    }))
  );

  return NextResponse.json({ order }, { status: 201 });
}
