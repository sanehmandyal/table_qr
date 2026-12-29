import express from "express";
import crypto from "node:crypto";
import {
  HotelPaymentConfig,
  HotelSubscription,
  Order,
  Payment,
  WebhookEvent,
} from "../models/index.js";
import { decryptSecret } from "../utils/encryption.js";
import { emitToHotel } from "../sockets/index.js";

const router = express.Router();

function verifyHmac(rawBody, signature, secret) {
  if (!signature || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

router.post("/razorpay/platform", async (req, res) => {
  const rawBody = req.rawBody || "";
  const signature = req.headers["x-razorpay-signature"];
  const eventId = req.headers["x-razorpay-event-id"];
  const secret = process.env.RAZORPAY_PLATFORM_WEBHOOK_SECRET;

  if (!verifyHmac(rawBody, signature, secret)) {
    return res.status(400).json({ error: "Invalid webhook signature" });
  }

  if (eventId && (await WebhookEvent.findOne({ eventId }))) {
    return res.json({ ok: true, duplicate: true });
  }

  const payload = JSON.parse(rawBody);
  const entity = payload.payload?.payment?.entity;

  if (payload.event === "payment.captured" && entity?.notes?.kind === "subscription") {
    const hotelId = entity.notes.hotel_id;
    const planId = entity.notes.plan_id;
    const billingCycle = entity.notes.billing_cycle === "yearly" ? "yearly" : "monthly";
    if (hotelId && planId) {
      const days = billingCycle === "yearly" ? 365 : 30;
      const now = new Date();
      const periodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      await Promise.all([
        HotelSubscription.updateOne(
          { hotelId },
          {
            hotelId,
            planId,
            status: "active",
            billingCycle,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
          { upsert: true }
        ),
        Payment.updateOne(
          { razorpayOrderId: entity.order_id, hotelId },
          { razorpayPaymentId: entity.id, status: "paid" }
        ),
      ]);
    }
  }

  if (eventId) {
    await WebhookEvent.create({ eventId, source: "razorpay_platform" });
  }
  res.json({ ok: true });
});

router.post("/razorpay/hotel/:hotelId", async (req, res) => {
  const { hotelId } = req.params;
  const rawBody = req.rawBody || "";
  const signature = req.headers["x-razorpay-signature"];
  const eventId = req.headers["x-razorpay-event-id"];

  const cfg = await HotelPaymentConfig.findOne({ hotelId }).lean();
  const webhookSecret = cfg?.razorpayWebhookSecretEnc
    ? decryptSecret(cfg.razorpayWebhookSecretEnc)
    : null;

  if (!verifyHmac(rawBody, signature, webhookSecret)) {
    return res.status(400).json({ error: "Invalid webhook signature" });
  }

  if (eventId && (await WebhookEvent.findOne({ eventId }))) {
    return res.json({ ok: true, duplicate: true });
  }

  const payload = JSON.parse(rawBody);
  const entity = payload.payload?.payment?.entity;

  if (payload.event === "payment.captured" && entity?.notes?.order_id) {
    const orderId = entity.notes.order_id;
    await Promise.all([
      Order.updateOne({ _id: orderId, hotelId }, { paymentMethod: "razorpay", paymentStatus: "paid" }),
      Payment.updateOne(
        { razorpayOrderId: entity.order_id, hotelId },
        { razorpayPaymentId: entity.id, status: "paid" }
      ),
    ]);
    emitToHotel(hotelId, "order:updated", { orderId, paymentStatus: "paid" });
  }

  if (eventId) {
    await WebhookEvent.create({ eventId, source: `razorpay_hotel:${hotelId}` });
  }
  res.json({ ok: true });
});

export default router;
