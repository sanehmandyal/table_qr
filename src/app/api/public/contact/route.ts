import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCollection, isMongoConfigured } from "@/lib/db/mongo";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { verifySameOrigin } from "@/lib/security/csrf";
import { optionalPhoneSchema } from "@/lib/security/phone";

const contactSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(255),
  hotelName: z.string().max(120).optional(),
  phone: optionalPhoneSchema,
  message: z.string().min(5).max(1000),
});

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const limit = checkRateLimit(`contact:${ip}`, 5, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Please fill all required fields." },
      { status: 400 }
    );
  }

  if (!isMongoConfigured()) {
    return NextResponse.json(
      { error: "Database not configured. Please add your MONGODB_URI to .env.local." },
      { status: 503 }
    );
  }

  const col = await getCollection("contact_inquiries");
  await col.insertOne({
    id: crypto.randomUUID(),
    name: parsed.data.name.trim(),
    email: parsed.data.email.trim().toLowerCase(),
    hotel_name: parsed.data.hotelName?.trim() || null,
    phone: parsed.data.phone?.trim() || null,
    message: parsed.data.message.trim(),
    created_at: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true });
}
