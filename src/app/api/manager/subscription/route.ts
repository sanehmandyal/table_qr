import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { requireRole, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { getPlatformRazorpayClient, verifyRazorpaySignature } from "@/lib/payments/razorpay";
import { verifySameOrigin } from "@/lib/security/csrf";
import { writeAuditLog } from "@/lib/audit";

const createSubOrderSchema = z.object({
  planSlug: z.enum(["starter", "growth", "enterprise"]),
  billingCycle: z.enum(["monthly", "yearly"]),
});

const verifySubSchema = z.object({
  planSlug: z.enum(["starter", "growth", "enterprise"]),
  billingCycle: z.enum(["monthly", "yearly"]),
  razorpayOrderId: z.string().min(5),
  razorpayPaymentId: z.string().min(5),
  razorpaySignature: z.string().min(10),
});

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    const body = await request.json().catch(() => null);
    const parsed = createSubOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid subscription selection" }, { status: 400 });
    }

    const [plansCol, paymentsCol] = await Promise.all([
      getCollection("subscription_plans"),
      getCollection("payments"),
    ]);

    const plan = await plansCol.findOne({ slug: parsed.data.planSlug, is_active: true });
    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const amountPaise =
      parsed.data.billingCycle === "yearly" ? plan.price_yearly_paise : plan.price_monthly_paise;

    const { razorpay, keyId } = getPlatformRazorpayClient();
    const rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `sub_${hotelId.slice(0, 8)}_${Date.now()}`,
      notes: {
        hotel_id: hotelId,
        plan_id: plan.id,
        billing_cycle: parsed.data.billingCycle,
        kind: "subscription",
      },
    });

    await paymentsCol.insertOne({
      id: crypto.randomUUID(),
      hotel_id: hotelId,
      order_id: null,
      payment_kind: "subscription",
      razorpay_order_id: rzpOrder.id,
      razorpay_payment_id: null,
      amount_paise: amountPaise,
      currency: "INR",
      status: "pending",
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      razorpayOrderId: rzpOrder.id,
      keyId,
      amountPaise,
      planName: plan.name,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not initiate subscription payment" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    const body = await request.json().catch(() => null);
    const parsed = verifySubSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid verification payload" }, { status: 400 });
    }

    const secret = process.env.RAZORPAY_PLATFORM_KEY_SECRET;
    if (!secret) {
      return NextResponse.json({ error: "Platform secret missing" }, { status: 500 });
    }

    const valid = verifyRazorpaySignature(
      `${parsed.data.razorpayOrderId}|${parsed.data.razorpayPaymentId}`,
      parsed.data.razorpaySignature,
      secret
    );
    if (!valid) {
      return NextResponse.json({ error: "Invalid payment signature" }, { status: 400 });
    }

    const [plansCol, subsCol, paymentsCol] = await Promise.all([
      getCollection("subscription_plans"),
      getCollection("hotel_subscriptions"),
      getCollection("payments"),
    ]);

    const plan = await plansCol.findOne({ slug: parsed.data.planSlug });
    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    const days = parsed.data.billingCycle === "yearly" ? 365 : 30;
    const now = new Date();
    const periodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

    await Promise.all([
      subsCol.updateOne(
        { hotel_id: hotelId },
        {
          $set: {
            hotel_id: hotelId,
            plan_id: plan.id,
            status: "active",
            billing_cycle: parsed.data.billingCycle,
            current_period_start: now.toISOString(),
            current_period_end: periodEnd,
            updated_at: now.toISOString(),
          },
        },
        { upsert: true }
      ),
      paymentsCol.updateOne(
        { razorpay_order_id: parsed.data.razorpayOrderId, hotel_id: hotelId },
        { $set: { razorpay_payment_id: parsed.data.razorpayPaymentId, status: "paid" } }
      ),
    ]);

    await writeAuditLog({
      hotelId,
      actorUserId: ctx.userId,
      actorRole: ctx.staff.role,
      action: "subscription.activated",
      targetType: "hotel_subscriptions",
      targetId: hotelId,
      metadata: { planSlug: parsed.data.planSlug, billingCycle: parsed.data.billingCycle },
    });

    return NextResponse.json({ ok: true, periodEnd });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
