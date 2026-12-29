import express from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import QRCode from "qrcode";
import { z } from "zod";
import { Hotel, HotelStaff, HotelSubscription, SubscriptionPlan } from "../models/index.js";
import {
  requireAuth,
  requireRole,
  SESSION_COOKIE_NAME,
  setAuthCookie,
  signSessionToken,
} from "../middleware/auth.js";
import { optionalPhoneSchema, slugify, writeAuditLog } from "../utils/helpers.js";
import { decryptSecret, encryptSecret } from "../utils/encryption.js";
import { buildTotpUri, generateTotpSecret, verifyTotpCode } from "../utils/totp.js";

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { error: "Too many auth attempts. Please try again later." },
});

const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(6).max(128),
});

const registerSchema = z.object({
  hotelName: z.string().min(2).max(120),
  managerName: z.string().min(2).max(120),
  email: z.string().email().max(255),
  phone: optionalPhoneSchema,
  password: z.string().min(8).max(128),
  planSlug: z.enum(["starter", "growth", "enterprise"]).default("starter"),
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post("/login", authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid email or password format." });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const staff = await HotelStaff.findOne({ email });
  if (!staff || !(await bcrypt.compare(parsed.data.password, staff.passwordHash))) {
    await writeAuditLog({ action: "auth.login_failed", metadata: { email }, ipAddress: req.ip });
    return res.status(401).json({ error: "Invalid email or password." });
  }

  if (!staff.isActive) {
    return res.status(403).json({ error: "Account is inactive." });
  }

  const token = signSessionToken({
    userId: String(staff._id),
    hotelId: staff.hotelId ? String(staff.hotelId) : null,
    role: staff.role,
    email: staff.email,
    aal: "aal1",
  });

  setAuthCookie(res, token);

  await writeAuditLog({
    hotelId: staff.hotelId,
    actorUserId: staff._id,
    actorRole: staff.role,
    action: "auth.login_success",
    ipAddress: req.ip,
  });

  let redirectTo = "/dashboard";
  if (staff.role === "kitchen_staff") redirectTo = "/kitchen";
  if (staff.role === "super_admin") redirectTo = "/admin/mfa";

  return res.json({
    role: staff.role,
    requiresMfa: staff.role === "super_admin",
    redirectTo,
  });
});

router.post("/register-hotel", authLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input." });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existing = await HotelStaff.findOne({ email });
  if (existing) {
    return res.status(400).json({ error: "An account with this email already exists." });
  }

  const plan = await SubscriptionPlan.findOne({ slug: parsed.data.planSlug, isActive: true });
  if (!plan) {
    return res.status(400).json({ error: "Selected subscription plan not found." });
  }

  const slug = `${slugify(parsed.data.hotelName) || "hotel"}-${Math.random().toString(36).slice(2, 6)}`;
  const hotel = await Hotel.create({
    name: parsed.data.hotelName.trim(),
    slug,
    status: "active",
    email,
    phone: parsed.data.phone?.trim() || null,
  });

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const manager = await HotelStaff.create({
    hotelId: hotel._id,
    role: "hotel_manager",
    fullName: parsed.data.managerName.trim(),
    email,
    passwordHash,
    isActive: true,
  });

  const trialDays = plan.trialDays || 14;
  const trialEndsAt = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000);
  await HotelSubscription.create({
    hotelId: hotel._id,
    planId: plan._id,
    status: "trialing",
    billingCycle: "monthly",
    trialEndsAt,
    currentPeriodStart: new Date(),
    currentPeriodEnd: trialEndsAt,
  });

  await writeAuditLog({
    hotelId: hotel._id,
    actorUserId: manager._id,
    actorRole: "hotel_manager",
    action: "hotel.registered_trial",
    targetType: "hotel",
    targetId: hotel._id,
    ipAddress: req.ip,
  });

  return res.status(201).json({
    ok: true,
    hotelId: hotel._id,
    message: "Hotel created with a 14-day free trial. You can now sign in.",
  });
});

router.post("/logout", (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
  res.json({ ok: true });
});

router.get("/mfa", requireAuth, requireRole(["super_admin"], { allowAal1ForSetup: true }), async (req, res) => {
  const staff = await HotelStaff.findById(req.user.userId);
  if (staff?.mfaSecretEnc) {
    return res.json({ enrolled: true, qrDataUrl: null });
  }
  const secret = generateTotpSecret();
  staff.mfaPendingSecretEnc = encryptSecret(secret);
  await staff.save();
  const qrDataUrl = await QRCode.toDataURL(buildTotpUri(secret, req.user.email), { width: 240 });
  res.json({ enrolled: false, qrDataUrl });
});

router.post("/mfa", requireAuth, requireRole(["super_admin"], { allowAal1ForSetup: true }), async (req, res) => {
  const parsed = z.object({ code: z.string().regex(/^\d{6}$/) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a 6-digit code." });

  const staff = await HotelStaff.findById(req.user.userId);
  const enc = staff?.mfaSecretEnc || staff?.mfaPendingSecretEnc;
  if (!enc) return res.status(400).json({ error: "2FA setup not initialized." });

  if (!verifyTotpCode(decryptSecret(enc), parsed.data.code)) {
    return res.status(401).json({ error: "Invalid 6-digit code." });
  }

  if (!staff.mfaSecretEnc && staff.mfaPendingSecretEnc) {
    staff.mfaSecretEnc = staff.mfaPendingSecretEnc;
    staff.mfaPendingSecretEnc = null;
    await staff.save();
  }

  const upgraded = signSessionToken({
    userId: String(staff._id),
    hotelId: null,
    role: "super_admin",
    email: staff.email,
    aal: "aal2",
  });
  setAuthCookie(res, upgraded);
  res.json({ ok: true });
});

export default router;
