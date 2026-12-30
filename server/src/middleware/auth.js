import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { connectDB, isMongoConfigured } from "../config/db.js";
import { Hotel, HotelStaff, HotelSubscription, SubscriptionPlan } from "../models/index.js";

export async function requireDb(_req, res, next) {
  if (!isMongoConfigured()) {
    return res.status(503).json({
      error: "Database not configured. Please add your MONGODB_URI to server/.env.",
    });
  }
  if (mongoose.connection.readyState !== 1) {
    try {
      await connectDB();
    } catch {
      return res.status(503).json({
        error: "MongoDB Atlas unreachable. Add your current IP in Atlas Network Access and try again.",
      });
    }
  }
  next();
}

export const SESSION_COOKIE_NAME = "tabletap_session";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters.");
  }
  return secret;
}

export function signSessionToken(payload) {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}

export function verifySessionToken(token) {
  try {
    return jwt.verify(token, getJwtSecret());
  } catch {
    return null;
  }
}

export function setAuthCookie(res, token) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (!token) return res.status(401).json({ error: "Authentication required" });

    const decoded = verifySessionToken(token);
    if (!decoded?.userId) return res.status(401).json({ error: "Invalid session" });

    const staff = await HotelStaff.findOne({ _id: decoded.userId, isActive: true }).lean();
    if (!staff) return res.status(401).json({ error: "Account inactive or not found" });

    req.user = {
      userId: String(staff._id),
      hotelId: staff.hotelId ? String(staff.hotelId) : null,
      role: staff.role,
      email: staff.email,
      fullName: staff.fullName,
      aal: decoded.aal === "aal2" ? "aal2" : "aal1",
    };
    next();
  } catch {
    return res.status(401).json({ error: "Authentication failed" });
  }
}

export function requireRole(allowedRoles, options = {}) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Authentication required" });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: "Forbidden: insufficient permissions" });
    }
    if (req.user.role === "super_admin" && !options.allowAal1ForSetup && req.user.aal !== "aal2") {
      return res.status(403).json({ error: "Super Admin requires 2FA verification (AAL2)" });
    }
    next();
  };
}

/**
 * Replaces PostgreSQL RLS: guarantees every hotel-scoped route uses ONLY req.user.hotelId.
 */
export function requireHotelScope(req, res, next) {
  if (!req.user?.hotelId) {
    return res.status(403).json({ error: "No hotel scope associated with this account" });
  }
  req.hotelId = req.user.hotelId;
  next();
}

export function verifySameOrigin(req, res, next) {
  const origin = req.headers.origin;
  if (!origin) return next();
  const allowed = process.env.CLIENT_URL || "http://localhost:5173";
  try {
    const reqOrigin = new URL(origin);
    const allowedOrigin = new URL(allowed);
    if (reqOrigin.origin === allowedOrigin.origin) return next();
    // In local development, allow LAN IP access from mobile phones on the same Wi-Fi
    if (
      process.env.NODE_ENV !== "production" &&
      (reqOrigin.hostname === "localhost" ||
        reqOrigin.hostname === "127.0.0.1" ||
        /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(reqOrigin.hostname))
    ) {
      return next();
    }
    return res.status(403).json({ error: "Cross-origin request blocked" });
  } catch {
    return res.status(403).json({ error: "Invalid origin header" });
  }
}

export async function assertHotelOperational(hotelId, mode = "write") {
  const hotel = await Hotel.findById(hotelId).lean();
  if (!hotel) {
    const err = new Error("Hotel not found");
    err.status = 404;
    throw err;
  }
  if (hotel.status === "suspended") {
    const err = new Error("Hotel account is suspended. Contact support.");
    err.status = 403;
    throw err;
  }
  if (hotel.status === "pending" && mode === "write") {
    const err = new Error("Hotel account is pending approval.");
    err.status = 403;
    throw err;
  }

  const sub = await HotelSubscription.findOne({ hotelId }).lean();
  if (!sub) {
    if (mode === "read") return { ok: true, subscriptionStatus: "expired", maxTables: 0, maxStaff: 0 };
    const err = new Error("No active subscription found.");
    err.status = 403;
    throw err;
  }

  const now = Date.now();
  const isExpired =
    sub.status === "expired" ||
    sub.status === "cancelled" ||
    (sub.status === "trialing" && sub.trialEndsAt && new Date(sub.trialEndsAt).getTime() < now) ||
    (sub.status === "active" && new Date(sub.currentPeriodEnd).getTime() < now);

  if (isExpired && mode === "write") {
    const err = new Error("Subscription expired. Account is in read-only mode until renewed.");
    err.status = 402;
    throw err;
  }

  const plan = await SubscriptionPlan.findById(sub.planId).lean();
  return {
    ok: true,
    subscriptionStatus: isExpired ? "expired" : sub.status,
    maxTables: plan?.maxTables ?? 15,
    maxStaff: plan?.maxStaff ?? 5,
  };
}
