import crypto from "node:crypto";
import Razorpay from "razorpay";
import { getCollection } from "@/lib/db/mongo";
import { decryptSecret } from "@/lib/security/encryption";

export function verifyRazorpaySignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function getPlatformRazorpayClient(): { razorpay: Razorpay; keyId: string } {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_PLATFORM_KEY_ID;
  const keySecret = process.env.RAZORPAY_PLATFORM_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error("Platform Razorpay credentials are not configured.");
  }
  return {
    keyId,
    razorpay: new Razorpay({ key_id: keyId, key_secret: keySecret }),
  };
}

export async function getHotelRazorpayClient(hotelId: string): Promise<{
  razorpay: Razorpay;
  keyId: string;
  keySecret: string;
  webhookSecret: string | null;
}> {
  const col = await getCollection<{
    hotel_id: string;
    razorpay_key_id: string;
    razorpay_key_secret_enc: string;
    razorpay_webhook_secret_enc?: string | null;
  }>("hotel_payment_configs");

  const config = await col.findOne({ hotel_id: hotelId });
  if (!config) {
    throw new Error("Hotel online payment keys are not configured.");
  }

  const keySecret = decryptSecret(config.razorpay_key_secret_enc);
  const webhookSecret = config.razorpay_webhook_secret_enc
    ? decryptSecret(config.razorpay_webhook_secret_enc)
    : null;

  return {
    keyId: config.razorpay_key_id,
    keySecret,
    webhookSecret,
    razorpay: new Razorpay({
      key_id: config.razorpay_key_id,
      key_secret: keySecret,
    }),
  };
}
