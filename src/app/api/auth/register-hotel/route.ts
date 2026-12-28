import { NextResponse } from "next/server";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getCollection, isMongoConfigured } from "@/lib/db/mongo";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { verifySameOrigin } from "@/lib/security/csrf";
import { slugify } from "@/lib/constants";
import { optionalPhoneSchema } from "@/lib/security/phone";
import { writeAuditLog } from "@/lib/audit";

const registerSchema = z.object({
  hotelName: z.string().min(2).max(120),
  managerName: z.string().min(2).max(120),
  email: z.string().email().max(255),
  phone: optionalPhoneSchema,
  password: z.string().min(8).max(128),
  planSlug: z.enum(["starter", "growth", "enterprise"]).default("starter"),
});

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const limit = checkRateLimit(`register:${ip}`, 5, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many registrations. Try again in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid registration details." },
      { status: 400 }
    );
  }

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database not configured. Please add your MONGODB_URI to .env.local." },
      { status: 503 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const [plansCol, staffCol, hotelsCol, subsCol] = await Promise.all([
    getCollection<{ id: string; trial_days: number }>("subscription_plans"),
    getCollection("hotel_staff"),
    getCollection("hotels"),
    getCollection("hotel_subscriptions"),
  ]);

  const existingUser = await staffCol.findOne({ email });
  if (existingUser) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 400 });
  }

  const plan = await plansCol.findOne({ slug: parsed.data.planSlug, is_active: true });
  if (!plan) {
    return NextResponse.json({ error: "Selected subscription plan not found." }, { status: 400 });
  }

  const hotelId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const baseSlug = slugify(parsed.data.hotelName) || "hotel";
  const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  await hotelsCol.insertOne({
    id: hotelId,
    name: parsed.data.hotelName.trim(),
    slug: uniqueSlug,
    status: "active",
    email,
    phone: parsed.data.phone?.trim() || null,
    address: null,
    logo_url: null,
    currency: "INR",
    tax_percent: 5,
    service_charge_percent: 0,
    online_payment_enabled: false,
    created_at: now,
    updated_at: now,
  });

  await staffCol.insertOne({
    id: userId,
    user_id: userId,
    hotel_id: hotelId,
    role: "hotel_manager",
    full_name: parsed.data.managerName.trim(),
    email,
    password_hash: passwordHash,
    is_active: true,
    created_at: now,
  });

  const trialDays = plan.trial_days || 14;
  const trialEnds = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toISOString();

  await subsCol.insertOne({
    id: crypto.randomUUID(),
    hotel_id: hotelId,
    plan_id: plan.id,
    status: "trialing",
    billing_cycle: "monthly",
    trial_ends_at: trialEnds,
    current_period_start: now,
    current_period_end: trialEnds,
    created_at: now,
    updated_at: now,
  });

  await writeAuditLog({
    hotelId,
    actorUserId: userId,
    actorRole: "hotel_manager",
    action: "hotel.registered_trial",
    targetType: "hotel",
    targetId: hotelId,
    ipAddress: ip,
  });

  return NextResponse.json({
    ok: true,
    hotelId,
    message: "Hotel created with a 14-day free trial. You can now sign in.",
  });
}
