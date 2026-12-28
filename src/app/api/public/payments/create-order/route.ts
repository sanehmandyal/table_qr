import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCollection } from "@/lib/db/mongo";
import { getHotelRazorpayClient } from "@/lib/payments/razorpay";
import { verifySameOrigin } from "@/lib/security/csrf";

const createPaymentSchema = z.object({
  qrToken: z.string().min(16).max(128),
  sessionToken: z.string().min(16).max(128),
  orderId: z.string().min(1),
});

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const body = await request.json().catch(() => null);
  const parsed = createPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment request" }, { status: 400 });
  }

  const [tablesCol, sessionsCol, ordersCol, hotelsCol, paymentsCol] = await Promise.all([
    getCollection("dining_tables"),
    getCollection("table_sessions"),
    getCollection("orders"),
    getCollection("hotels"),
    getCollection("payments"),
  ]);

  const table = await tablesCol.findOne({ qr_token: parsed.data.qrToken });
  if (!table) {
    return NextResponse.json({ error: "Invalid table" }, { status: 404 });
  }

  const session = await sessionsCol.findOne({
    table_id: table.id,
    hotel_id: table.hotel_id,
    session_token: parsed.data.sessionToken,
    status: { $in: ["open", "bill_requested"] },
  });

  if (!session) {
    return NextResponse.json({ error: "Table session is closed" }, { status: 403 });
  }

  const order = await ordersCol.findOne({
    id: parsed.data.orderId,
    session_id: session.id,
    hotel_id: table.hotel_id,
  });

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  if (order.payment_status === "paid") {
    return NextResponse.json({ error: "Order is already paid" }, { status: 400 });
  }

  const hotel = await hotelsCol.findOne({ id: table.hotel_id });
  if (!hotel?.online_payment_enabled) {
    return NextResponse.json({ error: "Online payment is disabled" }, { status: 400 });
  }

  try {
    const { razorpay, keyId } = await getHotelRazorpayClient(table.hotel_id);
    const rzpOrder = await razorpay.orders.create({
      amount: order.total_paise,
      currency: hotel.currency || "INR",
      receipt: `ord_${order.order_number}_${order.id.slice(0, 8)}`,
      notes: {
        hotel_id: table.hotel_id,
        order_id: order.id,
        kind: "food_order",
      },
    });

    await paymentsCol.insertOne({
      id: crypto.randomUUID(),
      hotel_id: table.hotel_id,
      order_id: order.id,
      payment_kind: "food_order",
      razorpay_order_id: rzpOrder.id,
      razorpay_payment_id: null,
      amount_paise: order.total_paise,
      currency: hotel.currency || "INR",
      status: "pending",
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      razorpayOrderId: rzpOrder.id,
      keyId,
      amountPaise: order.total_paise,
      currency: hotel.currency || "INR",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payment initialization failed" },
      { status: 500 }
    );
  }
}
