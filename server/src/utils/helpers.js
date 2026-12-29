import crypto from "node:crypto";
import { z } from "zod";
import { AuditLog } from "../models/index.js";

export function generateSecureToken(byteLength = 24) {
  return crypto.randomBytes(byteLength).toString("base64url");
}

export function slugify(input) {
  return String(input || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function normalizePhone(raw) {
  return String(raw || "").replace(/[\s\-()]/g, "").trim();
}

export function isValidPhoneNumber(raw) {
  const normalized = normalizePhone(raw);
  if (!/^\+?[1-9]\d{9,14}$/.test(normalized)) return false;
  const digits = normalized.replace(/^\+/, "");
  return !/^(\d)\1+$/.test(digits);
}

export const optionalPhoneSchema = z
  .string()
  .max(20)
  .transform((v) => v.trim())
  .refine((v) => v === "" || isValidPhoneNumber(v), {
    message: "Enter a valid 10 to 15 digit phone number.",
  })
  .optional()
  .nullable();

export function calculateOrderTotals(inputs, taxPercent, serviceChargePercent) {
  let subtotalPaise = 0;
  const lines = inputs.map((input) => {
    const addonsTotal = input.addons.reduce((sum, a) => sum + Math.max(0, a.pricePaise), 0);
    const unitPricePaise = Math.max(0, input.basePricePaise + input.variantDeltaPaise + addonsTotal);
    const lineTotalPaise = unitPricePaise * input.quantity;
    subtotalPaise += lineTotalPaise;
    return {
      menuItemId: input.itemId,
      itemName: input.itemName,
      variantName: input.variantName,
      addonsJson: input.addons.map((a) => ({
        id: a.id,
        name: a.name,
        pricePaise: a.pricePaise,
      })),
      unitPricePaise,
      quantity: input.quantity,
      lineTotalPaise,
      notes: input.notes,
    };
  });

  const taxPaise = Math.round((subtotalPaise * Math.max(0, taxPercent)) / 100);
  const serviceChargePaise = Math.round((subtotalPaise * Math.max(0, serviceChargePercent)) / 100);
  return {
    lines,
    subtotalPaise,
    taxPaise,
    serviceChargePaise,
    totalPaise: subtotalPaise + taxPaise + serviceChargePaise,
  };
}

export async function writeAuditLog(entry) {
  try {
    await AuditLog.create({
      hotelId: entry.hotelId || null,
      actorUserId: entry.actorUserId || null,
      actorRole: entry.actorRole || null,
      action: entry.action,
      targetType: entry.targetType || null,
      targetId: entry.targetId ? String(entry.targetId) : null,
      metadata: entry.metadata || {},
      ipAddress: entry.ipAddress || null,
    });
  } catch (err) {
    console.error("Audit log write failed:", err.message);
  }
}
