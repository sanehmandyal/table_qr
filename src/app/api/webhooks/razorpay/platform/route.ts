import { NextResponse } from "next/server";
import { getCollection } from "@/lib/db/mongo";
import { verifyRazorpaySignature } from "@/lib/payments/razorpay";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  const eventId = request.headers.get("x-razorpay-event-id");
  const secret = process.env.RAZORPAY_PLATFORM_WEBHOOK_SECRET;

  if (!signature || !secret || !verifyRazorpaySignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  const [eventsCol, subsCol, paymentsCol] = await Promise.all([
    getCollection("webhook_events"),
    getCollection("hotel_subscriptions"),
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

  if (eventType === "payment.captured" && entity?.notes?.kind === "subscription") {
    const hotelId = entity.notes.hotel_id as string | undefined;
    const planId = entity.notes.plan_id as string | undefined;
    const billingCycle = (entity.notes.billing_cycle as string) === "yearly" ? "yearly" : "monthly";

    if (hotelId && planId) {
      const days = billingCycle === "yearly" ? 365 : 30;
      const now = new Date();
      const periodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

      await Promise.all([
        subsCol.updateOne(
          { hotel_id: hotelId },
          {
            $set: {
              hotel_id: hotelId,
              plan_id: planId,
              status: "active",
              billing_cycle: billingCycle,
              current_period_start: now.toISOString(),
              current_period_end: periodEnd,
              updated_at: now.toISOString(),
            },
          },
          { upsert: true }
        ),
        paymentsCol.updateOne(
          { razorpay_order_id: entity.order_id, hotel_id: hotelId },
          { $set: { razorpay_payment_id: entity.id, status: "paid" } }
        ),
      ]);
    }
  }

  if (eventId) {
    await eventsCol.insertOne({
      id: eventId,
      source: "razorpay_platform",
      processed_at: new Date().toISOString(),
    });
  }

  return NextResponse.json({ ok: true });
}
