import express from "express";
import { z } from "zod";
import {
  assertHotelOperational,
  requireAuth,
  requireHotelScope,
  requireRole,
} from "../middleware/auth.js";
import {
  DiningTable,
  Hotel,
  Order,
  OrderItem,
  TableSession,
  WaiterCall,
} from "../models/index.js";
import { emitToHotel, emitToSession } from "../sockets/index.js";
import { generateSecureToken, writeAuditLog } from "../utils/helpers.js";

const router = express.Router();

const VALID_TRANSITIONS = {
  received: ["accepted", "preparing", "rejected", "cancelled"],
  accepted: ["preparing", "ready", "rejected", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["served", "completed"],
  served: ["completed"],
  completed: [],
  rejected: [],
  cancelled: [],
};

const MANAGER_ROLES = ["restaurant_admin", "hotel_manager", "manager"];

router.use(
  requireAuth,
  requireHotelScope,
  requireRole(["restaurant_admin", "hotel_manager", "manager", "waiter", "kitchen_staff"])
);

router.get("/orders", async (req, res) => {
  const filter = { hotelId: req.hotelId };
  if (req.query.since) {
    filter.updatedAt = { $gte: new Date(String(req.query.since)) };
  }

  const [orders, tables, waiterCalls] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
    DiningTable.find({ hotelId: req.hotelId }).lean(),
    WaiterCall.find({ hotelId: req.hotelId, status: "open" }).sort({ createdAt: -1 }).lean(),
  ]);

  const orderIds = orders.map((o) => o._id);
  const items = orderIds.length
    ? await OrderItem.find({ hotelId: req.hotelId, orderId: { $in: orderIds } }).lean()
    : [];

  const tableMap = new Map(tables.map((t) => [String(t._id), { name: t.name }]));

  res.json({
    orders: orders.map((o) => ({
      ...o,
      id: String(o._id),
      table: tableMap.get(String(o.tableId)) || { name: "Table" },
      items: items.filter((i) => String(i.orderId) === String(o._id)),
    })),
    waiterCalls: waiterCalls.map((c) => ({
      ...c,
      id: String(c._id),
      table: tableMap.get(String(c.tableId)) || { name: "Table" },
    })),
    serverTime: new Date().toISOString(),
  });
});

router.patch("/orders/:id", async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        status: z
          .enum(["accepted", "preparing", "ready", "served", "completed", "rejected", "cancelled"])
          .optional(),
        rejectionReason: z.string().max(250).optional(),
        paymentStatus: z.enum(["pending", "paid", "refunded"]).optional(),
        paymentMethod: z.enum(["counter", "cash", "razorpay"]).optional(),
        discountPaise: z.number().int().min(0).max(10_000_000).optional(),
        acknowledgeCallId: z.string().min(1).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid order update" });

    if (parsed.data.acknowledgeCallId) {
      await WaiterCall.updateOne(
        { _id: parsed.data.acknowledgeCallId, hotelId: req.hotelId },
        { status: "acknowledged" }
      );
      emitToHotel(req.hotelId, "waiter:acknowledged", { id: parsed.data.acknowledgeCallId });
      return res.json({ ok: true });
    }

    const existing = await Order.findOne({ _id: req.params.id, hotelId: req.hotelId });
    if (!existing) return res.status(404).json({ error: "Order not found" });

    if (parsed.data.status) {
      const allowed = VALID_TRANSITIONS[existing.status] || [];
      if (!allowed.includes(parsed.data.status)) {
        return res.status(400).json({
          error: `Cannot change status from ${existing.status} to ${parsed.data.status}`,
        });
      }
      if (parsed.data.status === "rejected" && !MANAGER_ROLES.includes(req.user.role)) {
        return res.status(403).json({ error: "Only Manager/Admin can reject orders." });
      }
      if (parsed.data.status === "rejected" && !parsed.data.rejectionReason?.trim()) {
        return res.status(400).json({ error: "Rejection reason is required." });
      }
      existing.status = parsed.data.status;
      if (parsed.data.rejectionReason) {
        existing.rejectionReason = parsed.data.rejectionReason.trim();
      }
    }

    if (parsed.data.paymentStatus) {
      if (!MANAGER_ROLES.includes(req.user.role) && req.user.role !== "waiter") {
        return res.status(403).json({ error: "Only Manager or Waiter can update payment status." });
      }
      existing.paymentStatus = parsed.data.paymentStatus;
    }
    if (parsed.data.paymentMethod) {
      existing.paymentMethod = parsed.data.paymentMethod;
    }
    if (parsed.data.discountPaise !== undefined) {
      if (!MANAGER_ROLES.includes(req.user.role)) {
        return res.status(403).json({ error: "Only Manager can apply discounts." });
      }
      existing.discountPaise = parsed.data.discountPaise;
      existing.totalPaise = Math.max(
        0,
        existing.subtotalPaise + existing.taxPaise + (existing.serviceChargePaise || 0) - parsed.data.discountPaise
      );
    }

    await existing.save();

    if (parsed.data.status === "rejected") {
      await writeAuditLog({
        hotelId: req.hotelId,
        actorUserId: req.user.userId,
        actorRole: req.user.role,
        action: "order.rejected",
        targetType: "order",
        targetId: existing._id,
        metadata: { reason: parsed.data.rejectionReason },
      });
    }

    const payload = { orderId: String(existing._id), status: existing.status, paymentStatus: existing.paymentStatus };
    emitToHotel(req.hotelId, "order:updated", payload);
    emitToSession(existing.sessionId, "order:updated", payload);

    res.json({ order: { ...existing.toObject(), id: String(existing._id) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/sessions", async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        tableId: z.string().min(1),
        action: z.enum(["open", "close"]),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid session action" });

    const table = await DiningTable.findOne({ _id: parsed.data.tableId, hotelId: req.hotelId });
    if (!table) return res.status(404).json({ error: "Table not found" });

    if (parsed.data.action === "open") {
      if (!table.isActive) return res.status(400).json({ error: "Table is disabled." });
      const existing = await TableSession.findOne({
        tableId: table._id,
        hotelId: req.hotelId,
        status: { $in: ["open", "bill_requested"] },
      });
      if (existing) return res.json({ session: existing });

      const session = await TableSession.create({
        hotelId: req.hotelId,
        tableId: table._id,
        sessionToken: generateSecureToken(24),
        status: "open",
        openedBy: req.user.userId,
      });
      emitToHotel(req.hotelId, "session:updated", { tableId: String(table._id), status: "open" });
      return res.status(201).json({ session });
    }

    const closed = await TableSession.findOneAndUpdate(
      { tableId: table._id, hotelId: req.hotelId, status: { $in: ["open", "bill_requested"] } },
      { status: "closed", closedBy: req.user.userId, closedAt: new Date() },
      { new: true }
    );
    emitToHotel(req.hotelId, "session:updated", { tableId: String(table._id), status: "closed" });
    if (closed) emitToSession(closed._id, "session:closed", {});
    res.json({ session: closed });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/orders/:id/invoice", async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, hotelId: req.hotelId }).lean();
  if (!order) return res.status(404).json({ error: "Order not found" });

  const [hotel, table, items] = await Promise.all([
    Hotel.findById(req.hotelId).lean(),
    DiningTable.findById(order.tableId).lean(),
    OrderItem.find({ orderId: order._id, hotelId: req.hotelId }).lean(),
  ]);

  const invoiceNumber = order.invoiceNumber || `INV-${String(order.orderNumber).padStart(4, "0")}`;
  res.json({
    invoiceNumber,
    order: { ...order, id: String(order._id) },
    hotel,
    table: table ? { name: table.name, tableNumber: table.tableNumber } : { name: "Table" },
    items,
  });
});

export default router;
