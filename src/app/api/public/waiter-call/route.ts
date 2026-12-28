import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCollection } from "@/lib/db/mongo";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { verifySameOrigin } from "@/lib/security/csrf";

const callSchema = z.object({
  qrToken: z.string().min(16).max(128),
  sessionToken: z.string().min(16).max(128),
  callType: z.enum(["waiter", "bill"]),
});

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const body = await request.json().catch(() => null);
  const parsed = callSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const limit = checkRateLimit(`call:${ip}:${parsed.data.qrToken}`, 5, 2 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Please wait ${limit.retryAfterSeconds}s before calling again.` },
      { status: 429 }
    );
  }

  const [tablesCol, sessionsCol, callsCol] = await Promise.all([
    getCollection("dining_tables"),
    getCollection("table_sessions"),
    getCollection("waiter_calls"),
  ]);

  const table = await tablesCol.findOne({ qr_token: parsed.data.qrToken });
  if (!table || !table.is_active) {
    return NextResponse.json({ error: "Invalid table" }, { status: 404 });
  }

  const session = await sessionsCol.findOne({
    table_id: table.id,
    hotel_id: table.hotel_id,
    session_token: parsed.data.sessionToken,
    status: { $in: ["open", "bill_requested"] },
  });

  if (!session) {
    return NextResponse.json({ error: "Table session is closed." }, { status: 403 });
  }

  await callsCol.insertOne({
    id: crypto.randomUUID(),
    hotel_id: table.hotel_id,
    table_id: table.id,
    session_id: session.id,
    call_type: parsed.data.callType,
    status: "open",
    created_at: new Date().toISOString(),
  });

  if (parsed.data.callType === "bill") {
    await sessionsCol.updateOne(
      { id: session.id, hotel_id: table.hotel_id },
      { $set: { status: "bill_requested" } }
    );
  }

  return NextResponse.json({ ok: true });
}
