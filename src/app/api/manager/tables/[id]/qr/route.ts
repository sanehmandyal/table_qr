import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { requireRole, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    const { id } = await context.params;

    const tablesCol = await getCollection<{ id: string; name: string; qr_token: string }>("dining_tables");
    const table = await tablesCol.findOne({ id, hotel_id: hotelId });

    if (!table) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
    const url = `${baseUrl}/t/${table.qr_token}`;
    const dataUrl = await QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: "M",
    });

    return NextResponse.json({
      tableId: table.id,
      tableName: table.name,
      url,
      dataUrl,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to generate QR" }, { status: 500 });
  }
}
