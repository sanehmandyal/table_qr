import { NextResponse } from "next/server";
import { getCollection } from "@/lib/db/mongo";
import { getHotelRazorpayClient, verifyRazorpaySignature } from "@/lib/payments/razorpay";

export async function POST(
  request: Request,
  context: { params: Promise<{ hotelId: string }> }
) {
  const { hotelId } = await context.params;
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  const eventId = request.headers.get("x-razorpay-event-id");

  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let webhookSecret: string | null = null;
  try {
    const client = await getHotelRazorpayClient(hotelId);
    webhookSecret = client.webhookSecret;
  } catch {
    return NextResponse.json({ error: "Hotel payment config not found" }, { status: 404 });
  }

  if (!webhookSecret || !verifyRazorpaySignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  const [eventsCol, ordersCol, paymentsCol] = await Promise.all([
    getCollection("webhook_events"),
    getCollection("orders"),
    getCollection("payments"),
  ]);

  if (eventId) {
    const existing = await eventsCol.findOne({ id: eventId });
    if (existing) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
  }

  const payload = JSON.parse(rawBody);
  const eventType: string = payload.event || "";
  const entity = payload.payload?.payment?.entity;

  if (eventType === "payment.captured" && entity?.notes?.order_id) {
    const orderId = entity.notes.order_id as string;
    await Promise.all([
      ordersCol.updateOne(
        { id: orderId, hotel_id: hotelId },
        { $set: { payment_method: "razorpay", payment_status: "paid", updated_at: new Date().toISOString() } }
      ),
      paymentsCol.updateOne(
        { razorpay_order_id: entity.order_id, hotel_id: hotelId },
        { $set: { razorpay_payment_id: entity.id, status: "paid" } }
      ),
    ]);
  }

  if (eventId) {
    await eventsCol.insertOne({
      id: eventId,
      source: `razorpay_hotel:${hotelId}`,
      processed_at: new Date().toISOString(),
    });
  }

  return NextResponse.json({ ok: true });
}
