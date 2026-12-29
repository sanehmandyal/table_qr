import express from "express";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import bcrypt from "bcryptjs";
import multer from "multer";
import QRCode from "qrcode";
import Razorpay from "razorpay";
import { z } from "zod";
import {
  assertHotelOperational,
  requireAuth,
  requireHotelScope,
  requireRole,
} from "../middleware/auth.js";
import { getGridFsBucket } from "../config/db.js";
import {
  DiningTable,
  Hotel,
  HotelPaymentConfig,
  HotelStaff,
  HotelSubscription,
  MenuAddon,
  MenuCategory,
  MenuItem,
  MenuVariant,
  Order,
  OrderItem,
  Payment,
  SubscriptionPlan,
  TableSession,
} from "../models/index.js";
import { decryptSecret, encryptSecret, maskKeyId } from "../utils/encryption.js";
import { generateSecureToken, optionalPhoneSchema, writeAuditLog } from "../utils/helpers.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

router.use(requireAuth, requireHotelScope);

// GET /api/manager/hotel
router.get("/hotel", requireRole(["hotel_manager", "kitchen_staff"]), async (req, res) => {
  const [hotel, sub] = await Promise.all([
    Hotel.findById(req.hotelId).lean(),
    HotelSubscription.findOne({ hotelId: req.hotelId }).populate("planId").lean(),
  ]);
  res.json({
    hotel: hotel ? { ...hotel, id: String(hotel._id) } : null,
    subscription: sub ? { ...sub, plan: sub.planId } : null,
  });
});

// PATCH /api/manager/hotel
router.patch("/hotel", requireRole(["hotel_manager"]), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        name: z.string().min(2).max(120).optional(),
        phone: optionalPhoneSchema,
        address: z.string().max(300).nullable().optional(),
        currency: z.enum(["INR", "USD", "EUR", "GBP", "AED"]).optional(),
        taxPercent: z.number().min(0).max(50).optional(),
        serviceChargePercent: z.number().min(0).max(30).optional(),
        onlinePaymentEnabled: z.boolean().optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    }

    const hotel = await Hotel.findByIdAndUpdate(req.hotelId, parsed.data, { new: true }).lean();
    await writeAuditLog({
      hotelId: req.hotelId,
      actorUserId: req.user.userId,
      actorRole: req.user.role,
      action: "hotel.settings_updated",
      targetType: "hotel",
      targetId: req.hotelId,
    });
    res.json({ hotel });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Staff CRUD
router.get("/staff", requireRole(["hotel_manager"]), async (req, res) => {
  const staff = await HotelStaff.find({ hotelId: req.hotelId })
    .select("-passwordHash -mfaSecretEnc -mfaPendingSecretEnc")
    .sort({ createdAt: 1 })
    .lean();
  res.json({ staff: staff.map((s) => ({ ...s, id: String(s._id) })) });
});

router.post("/staff", requireRole(["hotel_manager"]), async (req, res) => {
  try {
    const op = await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        fullName: z.string().min(2).max(120),
        email: z.string().email().max(255),
        password: z.string().min(8).max(128),
        role: z.enum(["hotel_manager", "kitchen_staff"]),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid staff data" });
    }

    const count = await HotelStaff.countDocuments({ hotelId: req.hotelId, isActive: true });
    if (count >= op.maxStaff) {
      return res.status(403).json({
        error: `Plan limit reached (${op.maxStaff} active staff). Upgrade your plan to add more.`,
      });
    }

    const email = parsed.data.email.trim().toLowerCase();
    if (await HotelStaff.findOne({ email })) {
      return res.status(400).json({ error: "Email already in use." });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const member = await HotelStaff.create({
      hotelId: req.hotelId,
      role: parsed.data.role,
      fullName: parsed.data.fullName.trim(),
      email,
      passwordHash,
      isActive: true,
    });

    await writeAuditLog({
      hotelId: req.hotelId,
      actorUserId: req.user.userId,
      actorRole: req.user.role,
      action: "staff.created",
      targetType: "hotel_staff",
      targetId: member._id,
      metadata: { role: parsed.data.role, email },
    });

    res.status(201).json({
      member: {
        id: String(member._id),
        fullName: member.fullName,
        email: member.email,
        role: member.role,
        isActive: member.isActive,
      },
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.delete("/staff/:id", requireRole(["hotel_manager"]), async (req, res) => {
  const target = await HotelStaff.findOne({ _id: req.params.id, hotelId: req.hotelId });
  if (!target) return res.status(404).json({ error: "Staff member not found" });
  if (String(target._id) === req.user.userId) {
    return res.status(400).json({ error: "You cannot remove yourself." });
  }
  target.isActive = false;
  await target.save();
  await writeAuditLog({
    hotelId: req.hotelId,
    actorUserId: req.user.userId,
    actorRole: req.user.role,
    action: "staff.deactivated",
    targetType: "hotel_staff",
    targetId: req.params.id,
  });
  res.json({ ok: true });
});

// Menu CRUD + GridFS Image Upload
router.get("/menu", requireRole(["hotel_manager", "kitchen_staff"]), async (req, res) => {
  const [categories, items, variants, addons] = await Promise.all([
    MenuCategory.find({ hotelId: req.hotelId }).sort({ sortOrder: 1 }).lean(),
    MenuItem.find({ hotelId: req.hotelId }).sort({ sortOrder: 1 }).lean(),
    MenuVariant.find({ hotelId: req.hotelId }).lean(),
    MenuAddon.find({ hotelId: req.hotelId }).lean(),
  ]);

  res.json({
    categories: categories.map((c) => ({ ...c, id: String(c._id) })),
    items: items.map((i) => ({
      ...i,
      id: String(i._id),
      variants: variants.filter((v) => String(v.itemId) === String(i._id)),
      addons: addons.filter((a) => String(a.itemId) === String(i._id)),
    })),
  });
});

router.post("/menu", requireRole(["hotel_manager"]), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    if (req.body?.type === "category") {
      const parsed = z.object({ name: z.string().min(1).max(80), sortOrder: z.number().int().default(0) }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid category" });
      const category = await MenuCategory.create({
        hotelId: req.hotelId,
        name: parsed.data.name.trim(),
        sortOrder: parsed.data.sortOrder,
      });
      return res.status(201).json({ category: { ...category.toObject(), id: String(category._id) } });
    }

    const parsed = z
      .object({
        categoryId: z.string().min(1),
        name: z.string().min(1).max(120),
        description: z.string().max(400).optional().nullable(),
        basePricePaise: z.number().int().min(0).max(10_000_000),
        dietary: z.enum(["veg", "non_veg", "vegan", "egg"]).default("veg"),
        imageUrl: z.string().max(500).optional().nullable().or(z.literal("")),
        variants: z.array(z.object({ name: z.string().min(1).max(60), priceDeltaPaise: z.number().int() })).max(20).optional(),
        addons: z.array(z.object({ name: z.string().min(1).max(60), pricePaise: z.number().int().min(0) })).max(20).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) return res.status(400).json({ error: "Invalid menu item" });

    const cat = await MenuCategory.findOne({ _id: parsed.data.categoryId, hotelId: req.hotelId });
    if (!cat) return res.status(404).json({ error: "Category not found in your hotel" });

    const item = await MenuItem.create({
      hotelId: req.hotelId,
      categoryId: cat._id,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      basePricePaise: parsed.data.basePricePaise,
      dietary: parsed.data.dietary,
      imageUrl: parsed.data.imageUrl || null,
    });

    if (parsed.data.variants?.length) {
      await MenuVariant.insertMany(
        parsed.data.variants.map((v) => ({
          hotelId: req.hotelId,
          itemId: item._id,
          name: v.name.trim(),
          priceDeltaPaise: v.priceDeltaPaise,
        }))
      );
    }
    if (parsed.data.addons?.length) {
      await MenuAddon.insertMany(
        parsed.data.addons.map((a) => ({
          hotelId: req.hotelId,
          itemId: item._id,
          name: a.name.trim(),
          pricePaise: a.pricePaise,
        }))
      );
    }

    res.status(201).json({ item: { ...item.toObject(), id: String(item._id) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.patch("/menu/items/:id", requireRole(["hotel_manager"]), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        name: z.string().min(1).max(120).optional(),
        description: z.string().max(400).nullable().optional(),
        basePricePaise: z.number().int().min(0).max(10_000_000).optional(),
        dietary: z.enum(["veg", "non_veg", "vegan", "egg"]).optional(),
        isAvailable: z.boolean().optional(),
        imageUrl: z.string().max(500).nullable().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update payload" });

    const item = await MenuItem.findOneAndUpdate(
      { _id: req.params.id, hotelId: req.hotelId },
      parsed.data,
      { new: true }
    ).lean();
    if (!item) return res.status(404).json({ error: "Menu item not found" });
    res.json({ item: { ...item, id: String(item._id) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.delete("/menu/items/:id", requireRole(["hotel_manager"]), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const deleted = await MenuItem.findOneAndDelete({ _id: req.params.id, hotelId: req.hotelId });
    if (!deleted) return res.status(404).json({ error: "Menu item not found" });
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/menu/upload", requireRole(["hotel_manager"]), upload.single("file"), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    if (!req.file) return res.status(400).json({ error: "No image file provided" });
    if (!["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
      return res.status(400).json({ error: "Only JPG, PNG, and WebP images are allowed" });
    }

    const bucket = getGridFsBucket();
    const filename = `${req.hotelId}_${crypto.randomUUID()}`;
    const uploadStream = bucket.openUploadStream(filename, {
      contentType: req.file.mimetype,
      metadata: { hotelId: req.hotelId },
    });

    await new Promise((resolve, reject) => {
      Readable.from(req.file.buffer).pipe(uploadStream).on("error", reject).on("finish", resolve);
    });

    res.json({ url: `/api/files/${uploadStream.id}` });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Upload failed" });
  }
});

// Tables & QR
router.get("/tables", requireRole(["hotel_manager", "kitchen_staff"]), async (req, res) => {
  const [tables, sessions] = await Promise.all([
    DiningTable.find({ hotelId: req.hotelId }).sort({ createdAt: 1 }).lean(),
    TableSession.find({ hotelId: req.hotelId, status: { $in: ["open", "bill_requested"] } }).lean(),
  ]);
  const sessionMap = new Map(sessions.map((s) => [String(s.tableId), s]));
  res.json({
    tables: tables.map((t) => ({
      ...t,
      id: String(t._id),
      activeSession: sessionMap.get(String(t._id)) ?? null,
    })),
  });
});

router.post("/tables", requireRole(["hotel_manager"]), async (req, res) => {
  try {
    const op = await assertHotelOperational(req.hotelId, "write");
    const parsed = z.object({ name: z.string().min(1).max(60) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid table name" });

    const count = await DiningTable.countDocuments({ hotelId: req.hotelId });
    if (count >= op.maxTables) {
      return res.status(403).json({
        error: `Plan limit reached (${op.maxTables} tables). Upgrade your plan to add more.`,
      });
    }

    const table = await DiningTable.create({
      hotelId: req.hotelId,
      name: parsed.data.name.trim(),
      qrToken: generateSecureToken(24),
      isActive: true,
    });
    res.status(201).json({ table: { ...table.toObject(), id: String(table._id) } });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not create table" });
  }
});

router.patch("/tables/:id", requireRole(["hotel_manager"]), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        name: z.string().min(1).max(60).optional(),
        isActive: z.boolean().optional(),
        regenerateQr: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update" });

    const updates = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim();
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    if (parsed.data.regenerateQr) updates.qrToken = generateSecureToken(24);

    const table = await DiningTable.findOneAndUpdate(
      { _id: req.params.id, hotelId: req.hotelId },
      updates,
      { new: true }
    ).lean();
    if (!table) return res.status(404).json({ error: "Table not found" });

    if (parsed.data.regenerateQr) {
      await writeAuditLog({
        hotelId: req.hotelId,
        actorUserId: req.user.userId,
        actorRole: req.user.role,
        action: "table.qr_regenerated",
        targetType: "dining_table",
        targetId: req.params.id,
      });
    }

    res.json({ table: { ...table, id: String(table._id) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/tables/:id/qr", requireRole(["hotel_manager"]), async (req, res) => {
  const table = await DiningTable.findOne({ _id: req.params.id, hotelId: req.hotelId }).lean();
  if (!table) return res.status(404).json({ error: "Table not found" });
  const baseUrl = process.env.CLIENT_URL || "http://localhost:5173";
  const url = `${baseUrl}/t/${table.qrToken}`;
  const dataUrl = await QRCode.toDataURL(url, { width: 512, margin: 2, errorCorrectionLevel: "M" });
  res.json({ tableId: String(table._id), tableName: table.name, url, dataUrl });
});

// Reports + CSV Export
router.get("/reports", requireRole(["hotel_manager"]), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "read");
    const days = Math.min(365, Math.max(1, Number(req.query.days || 30)));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [orders, orderItems, tables] = await Promise.all([
      Order.find({ hotelId: req.hotelId, createdAt: { $gte: since } }).sort({ createdAt: -1 }).lean(),
      OrderItem.find({ hotelId: req.hotelId }).lean(),
      DiningTable.find({ hotelId: req.hotelId }).lean(),
    ]);

    const tableMap = new Map(tables.map((t) => [String(t._id), t.name]));
    const validOrders = orders.filter((o) => !["rejected", "cancelled"].includes(o.status));
    const validIds = new Set(validOrders.map((o) => String(o._id)));

    const todayStr = new Date().toISOString().slice(0, 10);
    const monthStr = todayStr.slice(0, 7);
    let dailySalesPaise = 0;
    let monthlySalesPaise = 0;
    let totalSalesPaise = 0;

    for (const o of validOrders) {
      totalSalesPaise += o.totalPaise;
      const iso = new Date(o.createdAt).toISOString();
      if (iso.startsWith(todayStr)) dailySalesPaise += o.totalPaise;
      if (iso.startsWith(monthStr)) monthlySalesPaise += o.totalPaise;
    }

    const agg = new Map();
    for (const item of orderItems) {
      if (!validIds.has(String(item.orderId))) continue;
      const cur = agg.get(item.itemName) || { name: item.itemName, quantity: 0, revenuePaise: 0 };
      cur.quantity += item.quantity;
      cur.revenuePaise += item.lineTotalPaise;
      agg.set(item.itemName, cur);
    }
    const topItems = [...agg.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 10);

    if (req.query.format === "csv") {
      const esc = (v) => {
        const s = String(v ?? "");
        return s.includes(",") || s.includes('"') || s.includes("\n")
          ? `"${s.replace(/"/g, '""')}"`
          : s;
      };
      const header = "Order Number,Date,Table,Status,Payment Method,Payment Status,Subtotal,Tax,Service Charge,Total";
      const rows = orders.map((o) =>
        [
          esc(o.orderNumber),
          esc(new Date(o.createdAt).toISOString()),
          esc(tableMap.get(String(o.tableId)) || ""),
          esc(o.status),
          esc(o.paymentMethod),
          esc(o.paymentStatus),
          esc((o.subtotalPaise / 100).toFixed(2)),
          esc((o.taxPaise / 100).toFixed(2)),
          esc(((o.serviceChargePaise || 0) / 100).toFixed(2)),
          esc((o.totalPaise / 100).toFixed(2)),
        ].join(",")
      );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="orders-report-${todayStr}.csv"`);
      return res.send([header, ...rows].join("\n"));
    }

    res.json({
      summary: { dailySalesPaise, monthlySalesPaise, totalSalesPaise, orderCount: validOrders.length },
      topItems,
      orders: orders.slice(0, 50),
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Encrypted Hotel Razorpay Keys
router.get("/payment-config", requireRole(["hotel_manager"]), async (req, res) => {
  const cfg = await HotelPaymentConfig.findOne({ hotelId: req.hotelId }).lean();
  res.json({
    configured: Boolean(cfg),
    maskedKeyId: cfg ? maskKeyId(cfg.razorpayKeyId) : null,
    updatedAt: cfg?.updatedAt ?? null,
  });
});

router.put("/payment-config", requireRole(["hotel_manager"]), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        razorpayKeyId: z.string().min(8).max(120),
        razorpayKeySecret: z.string().min(8).max(200),
        razorpayWebhookSecret: z.string().max(200).optional().or(z.literal("")),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid Razorpay key format" });

    await HotelPaymentConfig.updateOne(
      { hotelId: req.hotelId },
      {
        hotelId: req.hotelId,
        razorpayKeyId: parsed.data.razorpayKeyId.trim(),
        razorpayKeySecretEnc: encryptSecret(parsed.data.razorpayKeySecret.trim()),
        razorpayWebhookSecretEnc: parsed.data.razorpayWebhookSecret?.trim()
          ? encryptSecret(parsed.data.razorpayWebhookSecret.trim())
          : null,
      },
      { upsert: true }
    );

    await writeAuditLog({
      hotelId: req.hotelId,
      actorUserId: req.user.userId,
      actorRole: req.user.role,
      action: "payment_keys.updated",
      targetType: "hotel_payment_configs",
      targetId: req.hotelId,
    });

    res.json({ ok: true, maskedKeyId: maskKeyId(parsed.data.razorpayKeyId.trim()) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Platform Subscription Checkout
router.post("/subscription", requireRole(["hotel_manager"]), async (req, res) => {
  const parsed = z
    .object({
      planSlug: z.enum(["starter", "growth", "enterprise"]),
      billingCycle: z.enum(["monthly", "yearly"]),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid subscription selection" });

  const plan = await SubscriptionPlan.findOne({ slug: parsed.data.planSlug, isActive: true });
  if (!plan) return res.status(404).json({ error: "Plan not found" });

  const keyId = process.env.RAZORPAY_PLATFORM_KEY_ID;
  const keySecret = process.env.RAZORPAY_PLATFORM_KEY_SECRET;
  if (!keyId || !keySecret) return res.status(500).json({ error: "Platform Razorpay not configured" });

  const amountPaise =
    parsed.data.billingCycle === "yearly" ? plan.priceYearlyPaise : plan.priceMonthlyPaise;
  const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const rzpOrder = await rzp.orders.create({
    amount: amountPaise,
    currency: "INR",
    receipt: `sub_${req.hotelId.slice(0, 8)}_${Date.now()}`,
    notes: {
      hotel_id: req.hotelId,
      plan_id: String(plan._id),
      billing_cycle: parsed.data.billingCycle,
      kind: "subscription",
    },
  });

  await Payment.create({
    hotelId: req.hotelId,
    paymentKind: "subscription",
    razorpayOrderId: rzpOrder.id,
    amountPaise,
    currency: "INR",
    status: "pending",
  });

  res.json({ razorpayOrderId: rzpOrder.id, keyId, amountPaise, planName: plan.name });
});

router.put("/subscription", requireRole(["hotel_manager"]), async (req, res) => {
  const parsed = z
    .object({
      planSlug: z.enum(["starter", "growth", "enterprise"]),
      billingCycle: z.enum(["monthly", "yearly"]),
      razorpayOrderId: z.string().min(5),
      razorpayPaymentId: z.string().min(5),
      razorpaySignature: z.string().min(10),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid verification payload" });

  const secret = process.env.RAZORPAY_PLATFORM_KEY_SECRET;
  const expected = crypto
    .createHmac("sha256", secret || "")
    .update(`${parsed.data.razorpayOrderId}|${parsed.data.razorpayPaymentId}`)
    .digest("hex");
  if (!secret || expected !== parsed.data.razorpaySignature) {
    return res.status(400).json({ error: "Invalid payment signature" });
  }

  const plan = await SubscriptionPlan.findOne({ slug: parsed.data.planSlug });
  if (!plan) return res.status(404).json({ error: "Plan not found" });

  const days = parsed.data.billingCycle === "yearly" ? 365 : 30;
  const now = new Date();
  const periodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  await Promise.all([
    HotelSubscription.updateOne(
      { hotelId: req.hotelId },
      {
        hotelId: req.hotelId,
        planId: plan._id,
        status: "active",
        billingCycle: parsed.data.billingCycle,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
      { upsert: true }
    ),
    Payment.updateOne(
      { razorpayOrderId: parsed.data.razorpayOrderId, hotelId: req.hotelId },
      { razorpayPaymentId: parsed.data.razorpayPaymentId, status: "paid" }
    ),
  ]);

  await writeAuditLog({
    hotelId: req.hotelId,
    actorUserId: req.user.userId,
    actorRole: req.user.role,
    action: "subscription.activated",
    targetType: "hotel_subscriptions",
    targetId: req.hotelId,
  });

  res.json({ ok: true, periodEnd: periodEnd.toISOString() });
});

export default router;
