import express from "express";
import crypto from "node:crypto";
import rateLimit from "express-rate-limit";
import Razorpay from "razorpay";
import { z } from "zod";
import { assertHotelOperational } from "../middleware/auth.js";
import {
  ContactInquiry,
  DiningTable,
  Hotel,
  HotelPaymentConfig,
  MenuAddon,
  MenuCategory,
  MenuItem,
  MenuVariant,
  nextHotelOrderNumber,
  Order,
  OrderItem,
  Payment,
  TableSession,
  WaiterCall,
} from "../models/index.js";
import { emitToHotel } from "../sockets/index.js";
import { decryptSecret } from "../utils/encryption.js";
import { calculateOrderTotals, generateSecureToken, optionalPhoneSchema } from "../utils/helpers.js";

const router = express.Router();

const orderLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 20,
  message: { error: "Too many orders from this device. Please wait a moment." },
});

const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { error: "Too many demo requests. Please try again later." },
});

router.get("/menu/:qrToken", async (req, res) => {
  const { qrToken } = req.params;
  if (!qrToken || qrToken.length < 16) return res.status(400).json({ error: "Invalid QR code" });

  const table = await DiningTable.findOne({ qrToken }).lean();
  if (!table || !table.isActive) {
    return res.status(404).json({ error: "This table QR code is inactive or invalid." });
  }

  try {
    await assertHotelOperational(table.hotelId, "write");
  } catch {
    return res.status(403).json({ error: "This restaurant is currently not accepting online orders." });
  }

  const [hotel, existingSession, categories, items, variants, addons] = await Promise.all([
    Hotel.findById(table.hotelId)
      .select(
        "name logoUrl coverImageUrl description address phone openingHours closingHours isAcceptingOrders currency taxPercent serviceChargePercent onlinePaymentEnabled"
      )
      .lean(),
    TableSession.findOne({
      tableId: table._id,
      hotelId: table.hotelId,
      status: { $in: ["open", "bill_requested"] },
    }).lean(),
    MenuCategory.find({ hotelId: table.hotelId, isActive: true }).sort({ sortOrder: 1 }).lean(),
    MenuItem.find({ hotelId: table.hotelId }).sort({ sortOrder: 1 }).lean(),
    MenuVariant.find({ hotelId: table.hotelId, isAvailable: true }).lean(),
    MenuAddon.find({ hotelId: table.hotelId, isAvailable: true }).lean(),
  ]);

  let session = existingSession;
  if (!session) {
    const created = await TableSession.create({
      hotelId: table.hotelId,
      tableId: table._id,
      sessionToken: generateSecureToken(24),
      status: "open",
    });
    session = created.toObject();
    emitToHotel(table.hotelId, "session:updated", { tableId: String(table._id), status: "open" });
  }

  let orders = [];
  if (session) {
    const rawOrders = await Order.find({ sessionId: session._id, hotelId: table.hotelId })
      .sort({ createdAt: 1 })
      .lean();
    const ids = rawOrders.map((o) => o._id);
    const oItems = ids.length
      ? await OrderItem.find({ hotelId: table.hotelId, orderId: { $in: ids } }).lean()
      : [];
    orders = rawOrders.map((o) => ({
      ...o,
      id: String(o._id),
      items: oItems.filter((i) => String(i.orderId) === String(o._id)),
    }));
  }

  res.json({
    hotel: hotel ? { ...hotel, id: String(hotel._id) } : null,
    table: { id: String(table._id), name: table.name },
    sessionOpen: Boolean(session),
    session: session
      ? { id: String(session._id), token: session.sessionToken, status: session.status }
      : null,
    categories: categories.map((c) => ({ ...c, id: String(c._id) })),
    items: items.map((i) => ({
      ...i,
      id: String(i._id),
      variants: variants
        .filter((v) => String(v.itemId) === String(i._id))
        .map((v) => ({ ...v, id: String(v._id) })),
      addons: addons
        .filter((a) => String(a.itemId) === String(i._id))
        .map((a) => ({ ...a, id: String(a._id) })),
    })),
    orders,
  });
});

router.post("/orders", orderLimiter, async (req, res) => {
  const parsed = z
    .object({
      qrToken: z.string().min(16).max(128),
      sessionToken: z.string().min(16).max(128),
      paymentMethod: z.enum(["counter", "cash", "qr", "razorpay"]).default("counter"),
      customerNotes: z.string().max(300).optional(),
      items: z
        .array(
          z.object({
            itemId: z.string().min(1),
            variantId: z.string().nullable().optional(),
            addonIds: z.array(z.string()).max(15).optional(),
            quantity: z.number().int().min(1).max(50),
            notes: z.string().max(200).optional(),
          })
        )
        .min(1)
        .max(50),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid order data." });
  }

  const table = await DiningTable.findOne({ qrToken: parsed.data.qrToken }).lean();
  if (!table || !table.isActive) {
    return res.status(404).json({ error: "Invalid or disabled table QR code." });
  }

  try {
    await assertHotelOperational(table.hotelId, "write");
  } catch (err) {
    return res.status(403).json({ error: err.message });
  }

  let session = await TableSession.findOne({
    tableId: table._id,
    hotelId: table.hotelId,
    status: { $in: ["open", "bill_requested"] },
  }).lean();

  if (!session) {
    const created = await TableSession.create({
      hotelId: table.hotelId,
      tableId: table._id,
      sessionToken: generateSecureToken(24),
      status: "open",
    });
    session = created.toObject();
    emitToHotel(table.hotelId, "session:updated", { tableId: String(table._id), status: "open" });
  }

  const hotel = await Hotel.findById(table.hotelId).lean();
  if (!hotel) return res.status(404).json({ error: "Hotel not found" });
  if (hotel.isAcceptingOrders === false) {
    return res.status(403).json({ error: "Restaurant is currently not accepting new orders." });
  }
  if (parsed.data.paymentMethod === "razorpay" && !hotel.onlinePaymentEnabled) {
    return res.status(400).json({ error: "Online payment is not enabled for this hotel." });
  }
  if (parsed.data.paymentMethod === "qr" && !hotel.qrPaymentEnabled) {
    return res.status(400).json({ error: "Direct QR payment is not enabled for this hotel." });
  }

  const itemIds = [...new Set(parsed.data.items.map((i) => i.itemId))];
  const [dbItems, dbVariants, dbAddons] = await Promise.all([
    MenuItem.find({ hotelId: table.hotelId, _id: { $in: itemIds } }).lean(),
    MenuVariant.find({ hotelId: table.hotelId, itemId: { $in: itemIds } }).lean(),
    MenuAddon.find({ hotelId: table.hotelId, itemId: { $in: itemIds } }).lean(),
  ]);

  const itemMap = new Map(dbItems.map((i) => [String(i._id), i]));
  const variantMap = new Map(dbVariants.map((v) => [String(v._id), v]));
  const addonMap = new Map(dbAddons.map((a) => [String(a._id), a]));

  const pricedInputs = [];
  for (const reqItem of parsed.data.items) {
    const dbItem = itemMap.get(reqItem.itemId);
    if (!dbItem) return res.status(400).json({ error: "Menu item not found for this hotel." });
    if (!dbItem.isAvailable) return res.status(400).json({ error: `${dbItem.name} is out of stock.` });

    let variantName = null;
    let variantDeltaPaise = 0;
    if (reqItem.variantId) {
      const dbVar = variantMap.get(reqItem.variantId);
      if (!dbVar || String(dbVar.itemId) !== String(dbItem._id) || !dbVar.isAvailable) {
        return res.status(400).json({ error: `Invalid variant for ${dbItem.name}.` });
      }
      variantName = dbVar.name;
      variantDeltaPaise = dbVar.priceDeltaPaise;
    }

    const addons = [];
    for (const addonId of reqItem.addonIds || []) {
      const dbAddon = addonMap.get(addonId);
      if (!dbAddon || String(dbAddon.itemId) !== String(dbItem._id) || !dbAddon.isAvailable) {
        return res.status(400).json({ error: `Invalid add-on for ${dbItem.name}.` });
      }
      addons.push({ id: String(dbAddon._id), name: dbAddon.name, pricePaise: dbAddon.pricePaise });
    }

    pricedInputs.push({
      itemId: dbItem._id,
      itemName: dbItem.name,
      basePricePaise: dbItem.basePricePaise,
      variantName,
      variantDeltaPaise,
      addons,
      quantity: reqItem.quantity,
      notes: reqItem.notes?.trim() || null,
    });
  }

  const computed = calculateOrderTotals(
    pricedInputs,
    Number(hotel.taxPercent || 0),
    Number(hotel.serviceChargePercent || 0)
  );
  const orderNumber = await nextHotelOrderNumber(table.hotelId);

  const order = await Order.create({
    hotelId: table.hotelId,
    tableId: table._id,
    sessionId: session._id,
    orderNumber,
    status: "received",
    subtotalPaise: computed.subtotalPaise,
    taxPaise: computed.taxPaise,
    serviceChargePaise: computed.serviceChargePaise,
    totalPaise: computed.totalPaise,
    paymentMethod: parsed.data.paymentMethod,
    paymentStatus: "pending",
    customerNotes: parsed.data.customerNotes?.trim() || null,
  });

  const savedItems = await OrderItem.insertMany(
    computed.lines.map((l) => ({ hotelId: table.hotelId, orderId: order._id, ...l }))
  );

  const orderPayload = {
    ...order.toObject(),
    id: String(order._id),
    table: { name: table.name },
    items: savedItems,
  };
  emitToHotel(table.hotelId, "order:created", orderPayload);

  res.status(201).json({ order: orderPayload });
});

router.post("/waiter-call", orderLimiter, async (req, res) => {
  const parsed = z
    .object({
      qrToken: z.string().min(16).max(128),
      sessionToken: z.string().min(16).max(128),
      callType: z.enum(["waiter", "bill"]),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request" });

  const table = await DiningTable.findOne({ qrToken: parsed.data.qrToken, isActive: true }).lean();
  if (!table) return res.status(404).json({ error: "Invalid table" });

  const session = await TableSession.findOne({
    tableId: table._id,
    hotelId: table.hotelId,
    sessionToken: parsed.data.sessionToken,
    status: { $in: ["open", "bill_requested"] },
  });
  if (!session) return res.status(403).json({ error: "Table session is closed." });

  let call = await WaiterCall.findOne({
    hotelId: table.hotelId,
    tableId: table._id,
    sessionId: session._id,
    callType: parsed.data.callType,
    acknowledgedAt: null,
  });
  if (!call) {
    call = await WaiterCall.create({
      hotelId: table.hotelId,
      tableId: table._id,
      sessionId: session._id,
      callType: parsed.data.callType,
    });
  } else {
    call.createdAt = new Date();
    await call.save();
  }

  if (parsed.data.callType === "bill") {
    session.status = "bill_requested";
    await session.save();
  }

  emitToHotel(table.hotelId, "waiter:called", {
    ...call.toObject(),
    id: String(call._id),
    table: { name: table.name },
  });

  res.json({ ok: true });
});

router.post("/payments/create-order", async (req, res) => {
  const parsed = z
    .object({
      qrToken: z.string().min(16),
      sessionToken: z.string().min(16),
      orderId: z.string().min(1),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid payment request" });

  const table = await DiningTable.findOne({ qrToken: parsed.data.qrToken }).lean();
  if (!table) return res.status(404).json({ error: "Invalid table" });

  const session = await TableSession.findOne({
    tableId: table._id,
    hotelId: table.hotelId,
    sessionToken: parsed.data.sessionToken,
    status: { $in: ["open", "bill_requested"] },
  }).lean();
  if (!session) return res.status(403).json({ error: "Table session is closed" });

  const order = await Order.findOne({
    _id: parsed.data.orderId,
    sessionId: session._id,
    hotelId: table.hotelId,
  }).lean();
  if (!order) return res.status(404).json({ error: "Order not found" });
  if (order.paymentStatus === "paid") return res.status(400).json({ error: "Order already paid" });

  const [hotel, cfg] = await Promise.all([
    Hotel.findById(table.hotelId).lean(),
    HotelPaymentConfig.findOne({ hotelId: table.hotelId }).lean(),
  ]);
  if (!hotel?.onlinePaymentEnabled || !cfg) {
    return res.status(400).json({ error: "Online payment is not configured for this hotel" });
  }

  const rzp = new Razorpay({
    key_id: cfg.razorpayKeyId,
    key_secret: decryptSecret(cfg.razorpayKeySecretEnc),
  });
  const rzpOrder = await rzp.orders.create({
    amount: order.totalPaise,
    currency: hotel.currency || "INR",
    receipt: `ord_${order.orderNumber}`,
    notes: { hotel_id: String(table.hotelId), order_id: String(order._id), kind: "food_order" },
  });

  await Payment.create({
    hotelId: table.hotelId,
    orderId: order._id,
    paymentKind: "food_order",
    razorpayOrderId: rzpOrder.id,
    amountPaise: order.totalPaise,
    currency: hotel.currency || "INR",
    status: "pending",
  });

  res.json({
    razorpayOrderId: rzpOrder.id,
    keyId: cfg.razorpayKeyId,
    amountPaise: order.totalPaise,
    currency: hotel.currency || "INR",
  });
});

router.post("/payments/verify", async (req, res) => {
  const parsed = z
    .object({
      qrToken: z.string().min(16),
      orderId: z.string().min(1),
      razorpayOrderId: z.string().min(5),
      razorpayPaymentId: z.string().min(5),
      razorpaySignature: z.string().min(10),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid verification payload" });

  const table = await DiningTable.findOne({ qrToken: parsed.data.qrToken }).lean();
  if (!table) return res.status(404).json({ error: "Invalid table" });

  const [order, cfg] = await Promise.all([
    Order.findOne({ _id: parsed.data.orderId, hotelId: table.hotelId }),
    HotelPaymentConfig.findOne({ hotelId: table.hotelId }).lean(),
  ]);
  if (!order || !cfg) return res.status(404).json({ error: "Order or config not found" });
  if (order.paymentStatus === "paid") return res.json({ ok: true, alreadyPaid: true });

  const expected = crypto
    .createHmac("sha256", decryptSecret(cfg.razorpayKeySecretEnc))
    .update(`${parsed.data.razorpayOrderId}|${parsed.data.razorpayPaymentId}`)
    .digest("hex");
  if (expected !== parsed.data.razorpaySignature) {
    return res.status(400).json({ error: "Invalid payment signature" });
  }

  order.paymentMethod = "razorpay";
  order.paymentStatus = "paid";
  await order.save();
  await Payment.updateOne(
    { razorpayOrderId: parsed.data.razorpayOrderId, hotelId: table.hotelId },
    { razorpayPaymentId: parsed.data.razorpayPaymentId, status: "paid" }
  );

  emitToHotel(table.hotelId, "order:updated", { orderId: String(order._id), paymentStatus: "paid" });
  res.json({ ok: true });
});

router.post("/contact", contactLimiter, async (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(2).max(120),
      email: z.string().email().max(255),
      hotelName: z.string().max(120).optional(),
      phone: optionalPhoneSchema,
      message: z.string().min(5).max(1000),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid inquiry" });
  }

  await ContactInquiry.create({
    name: parsed.data.name.trim(),
    email: parsed.data.email.trim().toLowerCase(),
    hotelName: parsed.data.hotelName?.trim() || null,
    phone: parsed.data.phone?.trim() || null,
    message: parsed.data.message.trim(),
  });

  res.status(201).json({ ok: true });
});

export default router;
