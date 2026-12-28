import { NextResponse } from "next/server";
import { z } from "zod";
import { getCollection } from "@/lib/db/mongo";
import { getHotelRazorpayClient, verifyRazorpaySignature } from "@/lib/payments/razorpay";
import { verifySameOrigin } from "@/lib/security/csrf";

const verifySchema = z.object({
  qrToken: z.string().min(16),
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(5),
  razorpayPaymentId: z.string().min(5),
  razorpaySignature: z.string().min(10),
});

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const body = await request.json().catch(() => null);
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification payload" }, { status: 400 });
  }

  const [tablesCol, ordersCol, paymentsCol] = await Promise.all([
    getCollection("dining_tables"),
    getCollection("orders"),
    getCollection("payments"),
  ]);

  const table = await tablesCol.findOne({ qr_token: parsed.data.qrToken });
  if (!table) {
    return NextResponse.json({ error: "Invalid table" }, { status: 404 });
  }

  const order = await ordersCol.findOne({ id: parsed.data.orderId, hotel_id: table.hotel_id });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.payment_status === "paid") {
    return NextResponse.json({ ok: true, alreadyPaid: true });
  }

  const { keySecret } = await getHotelRazorpayClient(table.hotel_id);
  const isValid = verifyRazorpaySignature(
    `${parsed.data.razorpayOrderId}|${parsed.data.razorpayPaymentId}`,
    parsed.data.razorpaySignature,
    keySecret
  );

  if (!isValid) {
    return NextResponse.json({ error: "Invalid payment signature" }, { status: 400 });
  }

  await Promise.all([
    ordersCol.updateOne(
      { id: order.id, hotel_id: table.hotel_id },
      { $set: { payment_method: "razorpay", payment_status: "paid", updated_at: new Date().toISOString() } }
    ),
    paymentsCol.updateOne(
      { razorpay_order_id: parsed.data.razorpayOrderId, hotel_id: table.hotel_id },
      { $set: { razorpay_payment_id: parsed.data.razorpayPaymentId, status: "paid" } }
    ),
  ]);

  return NextResponse.json({ ok: true });
}
