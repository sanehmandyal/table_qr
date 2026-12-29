import express from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AuditLog, Hotel, HotelSubscription, Order, SubscriptionPlan } from "../models/index.js";
import { writeAuditLog } from "../utils/helpers.js";

const router = express.Router();

router.use(requireAuth, requireRole(["super_admin"]));

router.get("/hotels", async (_req, res) => {
  const [hotels, plans, subs, totalOrders, audits] = await Promise.all([
    Hotel.find({}).sort({ createdAt: -1 }).lean(),
    SubscriptionPlan.find({}).sort({ priceMonthlyPaise: 1 }).lean(),
    HotelSubscription.find({}).populate("planId", "name").lean(),
    Order.countDocuments({}),
    AuditLog.find({}).sort({ createdAt: -1 }).limit(30).lean(),
  ]);

  const subMap = new Map(
    subs.map((s) => [String(s.hotelId), { ...s, plan: s.planId }])
  );

  res.json({
    hotels: hotels.map((h) => ({ ...h, id: String(h._id), subscription: subMap.get(String(h._id)) ?? null })),
    plans,
    stats: {
      totalHotels: hotels.length,
      activeHotels: hotels.filter((h) => h.status === "active").length,
      totalOrders,
    },
    audits,
  });
});

router.patch("/hotels", async (req, res) => {
  const parsed = z
    .object({
      hotelId: z.string().min(1),
      status: z.enum(["pending", "active", "suspended"]),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request" });

  const hotel = await Hotel.findByIdAndUpdate(
    parsed.data.hotelId,
    { status: parsed.data.status },
    { new: true }
  ).lean();
  if (!hotel) return res.status(404).json({ error: "Hotel not found" });

  await writeAuditLog({
    hotelId: hotel._id,
    actorUserId: req.user.userId,
    actorRole: "super_admin",
    action: `hotel.status_${parsed.data.status}`,
    targetType: "hotel",
    targetId: hotel._id,
  });

  res.json({ hotel });
});

export default router;
