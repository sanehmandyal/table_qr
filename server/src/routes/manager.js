import express from "express";
import crypto from "node:crypto";
import os from "node:os";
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
  StaffAttendance,
  StaffSalary,
  StaffTask,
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

const MANAGER_ROLES = ["restaurant_admin", "hotel_manager", "manager"];
const ALL_STAFF_ROLES = ["restaurant_admin", "hotel_manager", "manager", "waiter", "kitchen_staff"];

function getQrBaseUrl() {
  const configured = process.env.CLIENT_URL || "http://localhost:5173";
  if (process.env.NODE_ENV === "production" || !configured.includes("localhost")) {
    return configured;
  }
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === "IPv4" && !net.internal) {
        return `http://${net.address}:5173`;
      }
    }
  }
  return configured;
}

router.use(requireAuth, requireHotelScope);

async function saveImageToGridFs(hotelId, file) {
  const bucket = getGridFsBucket();
  const filename = `${hotelId}_${crypto.randomUUID()}`;
  const uploadStream = bucket.openUploadStream(filename, {
    contentType: file.mimetype,
    metadata: { hotelId },
  });
  await new Promise((resolve, reject) => {
    Readable.from(file.buffer).pipe(uploadStream).on("error", reject).on("finish", resolve);
  });
  return `/api/files/${uploadStream.id}`;
}

// GET /api/manager/hotel
router.get("/hotel", requireRole(ALL_STAFF_ROLES), async (req, res) => {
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
router.patch("/hotel", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        name: z.string().min(2).max(120).optional(),
        email: z.string().email().max(255).optional(),
        phone: optionalPhoneSchema,
        address: z.string().max(300).nullable().optional(),
        websiteUrl: z.string().max(255).nullable().optional().or(z.literal("")),
        openingHours: z.string().max(40).optional(),
        closingHours: z.string().max(40).optional(),
        description: z.string().max(600).nullable().optional(),
        timezone: z.string().max(60).optional(),
        isAcceptingOrders: z.boolean().optional(),
        currency: z.enum(["INR", "USD", "EUR", "GBP", "AED"]).optional(),
        taxPercent: z.number().min(0).max(50).optional(),
        serviceChargePercent: z.number().min(0).max(30).optional(),
        onlinePaymentEnabled: z.boolean().optional(),
        upiId: z.string().max(120).optional(),
        qrPaymentEnabled: z.boolean().optional(),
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
    res.json({ hotel: { ...hotel, id: String(hotel._id) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// POST /api/manager/hotel/logo (logo or cover image upload)
router.post("/hotel/logo", requireRole(MANAGER_ROLES), upload.single("file"), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    if (!req.file) return res.status(400).json({ error: "No image file provided" });
    if (!["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
      return res.status(400).json({ error: "Only JPG, PNG, and WebP images are allowed" });
    }
    const url = await saveImageToGridFs(req.hotelId, req.file);
    const field =
      req.query.kind === "cover"
        ? "coverImageUrl"
        : req.query.kind === "payment_qr"
        ? "paymentQrUrl"
        : "logoUrl";
    const hotel = await Hotel.findByIdAndUpdate(req.hotelId, { [field]: url }, { new: true }).lean();
    res.json({ url, hotel: { ...hotel, id: String(hotel._id) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Upload failed" });
  }
});

// Staff CRUD
router.get("/staff", requireRole(MANAGER_ROLES), async (req, res) => {
  const staff = await HotelStaff.find({ hotelId: req.hotelId })
    .select("-passwordHash -mfaSecretEnc -mfaPendingSecretEnc")
    .sort({ createdAt: 1 })
    .lean();
  res.json({ staff: staff.map((s) => ({ ...s, id: String(s._id) })) });
});

router.post("/staff", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    const op = await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        fullName: z.string().min(2).max(120),
        email: z.string().email().max(255),
        password: z.string().min(8).max(128),
        role: z.enum(["restaurant_admin", "hotel_manager", "manager", "waiter", "kitchen_staff"]),
        phone: z.string().max(20).optional(),
        monthlySalaryPaise: z.number().int().min(0).max(100_000_000).optional(),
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
      phone: parsed.data.phone?.trim() || "",
      monthlySalaryPaise: parsed.data.monthlySalaryPaise ?? 0,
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
        phone: member.phone,
        monthlySalaryPaise: member.monthlySalaryPaise,
        role: member.role,
        isActive: member.isActive,
      },
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.put("/staff/:id", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        fullName: z.string().min(2).max(120).optional(),
        role: z.enum(["restaurant_admin", "hotel_manager", "manager", "waiter", "kitchen_staff"]).optional(),
        phone: z.string().max(20).optional(),
        monthlySalaryPaise: z.number().int().min(0).max(100_000_000).optional(),
        isActive: z.boolean().optional(),
        newPassword: z.string().min(8).max(128).optional().or(z.literal("")),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid staff update" });

    const target = await HotelStaff.findOne({ _id: req.params.id, hotelId: req.hotelId });
    if (!target) return res.status(404).json({ error: "Staff member not found" });

    if (parsed.data.fullName) target.fullName = parsed.data.fullName.trim();
    if (parsed.data.role) target.role = parsed.data.role;
    if (parsed.data.phone !== undefined) target.phone = parsed.data.phone.trim();
    if (parsed.data.monthlySalaryPaise !== undefined) {
      target.monthlySalaryPaise = parsed.data.monthlySalaryPaise;
    }
    if (parsed.data.isActive !== undefined && String(target._id) !== req.user.userId) {
      target.isActive = parsed.data.isActive;
    }
    if (parsed.data.newPassword) {
      target.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    }
    await target.save();

    res.json({
      member: {
        id: String(target._id),
        fullName: target.fullName,
        email: target.email,
        role: target.role,
        isActive: target.isActive,
      },
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.delete("/staff/:id", requireRole(MANAGER_ROLES), async (req, res) => {
  const target = await HotelStaff.findOne({ _id: req.params.id, hotelId: req.hotelId });
  if (!target) return res.status(404).json({ error: "Staff member not found" });
  if (String(target._id) === req.user.userId) {
    return res.status(400).json({ error: "You cannot remove yourself." });
  }
  await HotelStaff.deleteOne({ _id: target._id, hotelId: req.hotelId });
  await writeAuditLog({
    hotelId: req.hotelId,
    actorUserId: req.user.userId,
    actorRole: req.user.role,
    action: "staff.deleted",
    targetType: "hotel_staff",
    targetId: req.params.id,
  });
  res.json({ ok: true });
});

// Staff Tasks
router.get("/staff/tasks", requireRole(MANAGER_ROLES), async (req, res) => {
  const [tasks, staffList] = await Promise.all([
    StaffTask.find({ hotelId: req.hotelId }).sort({ createdAt: -1 }).lean(),
    HotelStaff.find({ hotelId: req.hotelId }).select("fullName role").lean(),
  ]);
  const staffMap = new Map(staffList.map((s) => [String(s._id), s]));
  res.json({
    tasks: tasks.map((t) => ({
      ...t,
      id: String(t._id),
      staffName: staffMap.get(String(t.staffId))?.fullName || "Unknown",
      staffRole: staffMap.get(String(t.staffId))?.role || "",
    })),
  });
});

router.post("/staff/tasks", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        staffId: z.string().min(1),
        title: z.string().min(2).max(160),
        description: z.string().max(600).optional(),
        priority: z.enum(["low", "medium", "high"]).optional(),
        dueDate: z.string().optional().nullable(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid task data" });
    }

    const member = await HotelStaff.findOne({ _id: parsed.data.staffId, hotelId: req.hotelId }).lean();
    if (!member) return res.status(404).json({ error: "Staff member not found in your hotel." });

    const task = await StaffTask.create({
      hotelId: req.hotelId,
      staffId: member._id,
      title: parsed.data.title.trim(),
      description: parsed.data.description?.trim() || "",
      priority: parsed.data.priority || "medium",
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
      status: "pending",
      assignedBy: req.user.userId,
    });
    res.status(201).json({ task: { ...task.toObject(), id: String(task._id), staffName: member.fullName } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.patch("/staff/tasks/:taskId", requireRole(MANAGER_ROLES), async (req, res) => {
  const parsed = z
    .object({
      status: z.enum(["pending", "in_progress", "completed"]).optional(),
      priority: z.enum(["low", "medium", "high"]).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid task update" });

  const task = await StaffTask.findOneAndUpdate(
    { _id: req.params.taskId, hotelId: req.hotelId },
    { $set: parsed.data },
    { new: true }
  ).lean();
  if (!task) return res.status(404).json({ error: "Task not found" });
  res.json({ task: { ...task, id: String(task._id) } });
});

router.delete("/staff/tasks/:taskId", requireRole(MANAGER_ROLES), async (req, res) => {
  await StaffTask.deleteOne({ _id: req.params.taskId, hotelId: req.hotelId });
  res.json({ ok: true });
});

// Staff Attendance (Presence / Absence)
router.get("/staff/attendance", requireRole(MANAGER_ROLES), async (req, res) => {
  const { date, month } = req.query;
  const query = { hotelId: req.hotelId };
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    query.date = date;
  } else if (typeof month === "string" && /^\d{4}-\d{2}$/.test(month)) {
    query.date = { $regex: `^${month}-` };
  }
  const records = await StaffAttendance.find(query).sort({ date: -1 }).lean();
  res.json({ records: records.map((r) => ({ ...r, id: String(r._id) })) });
});

router.post("/staff/attendance", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        staffId: z.string().min(1),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        status: z.enum(["present", "absent", "half_day", "leave"]),
        notes: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid attendance data" });
    }

    const member = await HotelStaff.findOne({ _id: parsed.data.staffId, hotelId: req.hotelId }).lean();
    if (!member) return res.status(404).json({ error: "Staff member not found in your hotel." });

    const record = await StaffAttendance.findOneAndUpdate(
      { hotelId: req.hotelId, staffId: member._id, date: parsed.data.date },
      {
        $set: {
          status: parsed.data.status,
          notes: parsed.data.notes?.trim() || "",
          markedBy: req.user.userId,
        },
      },
      { upsert: true, new: true }
    ).lean();

    res.json({ record: { ...record, id: String(record._id) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Staff Salaries & Payslips
router.get("/staff/salaries", requireRole(MANAGER_ROLES), async (req, res) => {
  const { month } = req.query;
  const query = { hotelId: req.hotelId };
  if (typeof month === "string" && /^\d{4}-\d{2}$/.test(month)) {
    query.month = month;
  }
  const [salaries, staffList] = await Promise.all([
    StaffSalary.find(query).sort({ month: -1, createdAt: -1 }).lean(),
    HotelStaff.find({ hotelId: req.hotelId }).select("fullName role email phone").lean(),
  ]);
  const staffMap = new Map(staffList.map((s) => [String(s._id), s]));
  res.json({
    salaries: salaries.map((s) => ({
      ...s,
      id: String(s._id),
      staffName: staffMap.get(String(s.staffId))?.fullName || "Unknown",
      staffRole: staffMap.get(String(s.staffId))?.role || "",
      staffEmail: staffMap.get(String(s.staffId))?.email || "",
    })),
  });
});

router.post("/staff/salaries/generate", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        staffId: z.string().optional(),
        month: z.string().regex(/^\d{4}-\d{2}$/),
        workingDays: z.number().int().min(1).max(31).optional(),
        bonusPaise: z.number().int().min(0).max(50_000_000).optional(),
        deductionPaise: z.number().int().min(0).max(50_000_000).optional(),
        notes: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid salary request" });
    }

    const staffQuery = { hotelId: req.hotelId };
    if (parsed.data.staffId) staffQuery._id = parsed.data.staffId;
    const members = await HotelStaff.find(staffQuery).lean();
    if (!members.length) return res.status(404).json({ error: "No matching staff found." });

    const [yearNum, monthNum] = parsed.data.month.split("-").map(Number);
    const daysInMonth = parsed.data.workingDays || new Date(yearNum, monthNum, 0).getDate();

    const attendanceDocs = await StaffAttendance.find({
      hotelId: req.hotelId,
      staffId: { $in: members.map((m) => m._id) },
      date: { $regex: `^${parsed.data.month}-` },
    }).lean();

    const generated = [];
    for (const member of members) {
      const records = attendanceDocs.filter((a) => String(a.staffId) === String(member._id));
      const presentDays = records.filter((r) => r.status === "present").length;
      const halfDays = records.filter((r) => r.status === "half_day").length;
      const absentDays = records.filter((r) => r.status === "absent").length;
      const leaveDays = records.filter((r) => r.status === "leave").length;

      const base = member.monthlySalaryPaise || 0;
      const bonus = parsed.data.bonusPaise || 0;
      const extraDeduction = parsed.data.deductionPaise || 0;

      // If attendance was marked for this month, prorate absences; otherwise use full base salary minus any absent days.
      const effectivePaidDays =
        records.length > 0
          ? Math.max(0, daysInMonth - absentDays - halfDays * 0.5)
          : daysInMonth;
      const earnedBase = Math.round((base * effectivePaidDays) / daysInMonth);
      const netPayPaise = Math.max(0, earnedBase + bonus - extraDeduction);

      const doc = await StaffSalary.findOneAndUpdate(
        { hotelId: req.hotelId, staffId: member._id, month: parsed.data.month },
        {
          $set: {
            baseSalaryPaise: base,
            workingDays: daysInMonth,
            presentDays,
            halfDays,
            absentDays,
            leaveDays,
            bonusPaise: bonus,
            deductionPaise: extraDeduction,
            netPayPaise,
            notes: parsed.data.notes?.trim() || "",
          },
          $setOnInsert: { status: "generated" },
        },
        { upsert: true, new: true }
      ).lean();

      generated.push({ ...doc, id: String(doc._id), staffName: member.fullName });
    }

    res.json({ salaries: generated });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.patch("/staff/salaries/:salaryId", requireRole(MANAGER_ROLES), async (req, res) => {
  const parsed = z.object({ status: z.enum(["generated", "paid"]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid salary status" });

  const salary = await StaffSalary.findOneAndUpdate(
    { _id: req.params.salaryId, hotelId: req.hotelId },
    {
      $set: {
        status: parsed.data.status,
        paidAt: parsed.data.status === "paid" ? new Date() : null,
      },
    },
    { new: true }
  ).lean();
  if (!salary) return res.status(404).json({ error: "Salary record not found" });
  res.json({ salary: { ...salary, id: String(salary._id) } });
});

// Menu Categories & Items CRUD + GridFS Image Upload
router.get("/menu", requireRole(ALL_STAFF_ROLES), async (req, res) => {
  const [categories, items, variants, addons] = await Promise.all([
    MenuCategory.find({ hotelId: req.hotelId }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    MenuItem.find({ hotelId: req.hotelId }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    MenuVariant.find({ hotelId: req.hotelId }).lean(),
    MenuAddon.find({ hotelId: req.hotelId }).lean(),
  ]);

  res.json({
    categories: categories.map((c) => ({ ...c, id: String(c._id) })),
    items: items.map((i) => ({
      ...i,
      id: String(i._id),
      categoryId: String(i.categoryId),
      variants: variants
        .filter((v) => String(v.itemId) === String(i._id))
        .map((v) => ({ ...v, id: String(v._id) })),
      addons: addons
        .filter((a) => String(a.itemId) === String(i._id))
        .map((a) => ({ ...a, id: String(a._id) })),
    })),
  });
});

router.post("/menu", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    if (req.body?.type === "category") {
      const parsed = z
        .object({ name: z.string().min(1).max(80), sortOrder: z.number().int().default(0) })
        .safeParse(req.body);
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
        prepTimeMinutes: z.number().int().min(1).max(180).default(15),
        isPopular: z.boolean().default(false),
        isRecommended: z.boolean().default(false),
        isAvailable: z.boolean().default(true),
        imageUrl: z.string().max(500).optional().nullable().or(z.literal("")),
        variants: z
          .array(z.object({ name: z.string().min(1).max(60), priceDeltaPaise: z.number().int() }))
          .max(20)
          .optional(),
        addons: z
          .array(z.object({ name: z.string().min(1).max(60), pricePaise: z.number().int().min(0) }))
          .max(20)
          .optional(),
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
      prepTimeMinutes: parsed.data.prepTimeMinutes,
      isPopular: parsed.data.isPopular,
      isRecommended: parsed.data.isRecommended,
      isAvailable: parsed.data.isAvailable,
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

router.patch("/menu/categories/:id", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        name: z.string().min(1).max(80).optional(),
        sortOrder: z.number().int().optional(),
        isActive: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid category update" });

    const cat = await MenuCategory.findOneAndUpdate(
      { _id: req.params.id, hotelId: req.hotelId },
      parsed.data,
      { new: true }
    ).lean();
    if (!cat) return res.status(404).json({ error: "Category not found" });
    res.json({ category: { ...cat, id: String(cat._id) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.delete("/menu/categories/:id", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const itemCount = await MenuItem.countDocuments({
      categoryId: req.params.id,
      hotelId: req.hotelId,
    });
    if (itemCount > 0) {
      return res.status(400).json({ error: "Move or delete dishes in this category first." });
    }
    const del = await MenuCategory.findOneAndDelete({ _id: req.params.id, hotelId: req.hotelId });
    if (!del) return res.status(404).json({ error: "Category not found" });
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.patch("/menu/items/:id", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        categoryId: z.string().min(1).optional(),
        name: z.string().min(1).max(120).optional(),
        description: z.string().max(400).nullable().optional(),
        basePricePaise: z.number().int().min(0).max(10_000_000).optional(),
        dietary: z.enum(["veg", "non_veg", "vegan", "egg"]).optional(),
        prepTimeMinutes: z.number().int().min(1).max(180).optional(),
        isPopular: z.boolean().optional(),
        isRecommended: z.boolean().optional(),
        isAvailable: z.boolean().optional(),
        imageUrl: z.string().max(500).nullable().optional(),
        variants: z
          .array(z.object({ name: z.string().min(1).max(60), priceDeltaPaise: z.number().int() }))
          .max(20)
          .optional(),
        addons: z
          .array(z.object({ name: z.string().min(1).max(60), pricePaise: z.number().int().min(0) }))
          .max(20)
          .optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update payload" });

    const { variants, addons, ...itemUpdates } = parsed.data;
    const item = await MenuItem.findOneAndUpdate(
      { _id: req.params.id, hotelId: req.hotelId },
      itemUpdates,
      { new: true }
    ).lean();
    if (!item) return res.status(404).json({ error: "Menu item not found" });

    if (variants !== undefined) {
      await MenuVariant.deleteMany({ itemId: item._id, hotelId: req.hotelId });
      if (variants.length) {
        await MenuVariant.insertMany(
          variants.map((v) => ({
            hotelId: req.hotelId,
            itemId: item._id,
            name: v.name.trim(),
            priceDeltaPaise: v.priceDeltaPaise,
          }))
        );
      }
    }
    if (addons !== undefined) {
      await MenuAddon.deleteMany({ itemId: item._id, hotelId: req.hotelId });
      if (addons.length) {
        await MenuAddon.insertMany(
          addons.map((a) => ({
            hotelId: req.hotelId,
            itemId: item._id,
            name: a.name.trim(),
            pricePaise: a.pricePaise,
          }))
        );
      }
    }

    res.json({ item: { ...item, id: String(item._id) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.delete("/menu/items/:id", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const deleted = await MenuItem.findOneAndDelete({ _id: req.params.id, hotelId: req.hotelId });
    if (!deleted) return res.status(404).json({ error: "Menu item not found" });
    await Promise.all([
      MenuVariant.deleteMany({ itemId: req.params.id, hotelId: req.hotelId }),
      MenuAddon.deleteMany({ itemId: req.params.id, hotelId: req.hotelId }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post("/menu/upload", requireRole(MANAGER_ROLES), upload.single("file"), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    if (!req.file) return res.status(400).json({ error: "No image file provided" });
    if (!["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
      return res.status(400).json({ error: "Only JPG, PNG, and WebP images are allowed" });
    }
    const url = await saveImageToGridFs(req.hotelId, req.file);
    res.json({ url });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Upload failed" });
  }
});

// Tables & QR
router.get("/tables", requireRole(ALL_STAFF_ROLES), async (req, res) => {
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

router.get("/tables/qr-sheet", requireRole(MANAGER_ROLES), async (req, res) => {
  const [hotel, tables] = await Promise.all([
    Hotel.findById(req.hotelId).select("name logoUrl").lean(),
    DiningTable.find({ hotelId: req.hotelId, isActive: true }).sort({ createdAt: 1 }).lean(),
  ]);
  const baseUrl = getQrBaseUrl();
  const sheet = await Promise.all(
    tables.map(async (t) => {
      const url = `${baseUrl}/t/${t.qrToken}`;
      const dataUrl = await QRCode.toDataURL(url, { width: 320, margin: 2, errorCorrectionLevel: "M" });
      return {
        id: String(t._id),
        name: t.name,
        tableNumber: t.tableNumber || t.name,
        capacity: t.capacity || 4,
        url,
        dataUrl,
      };
    })
  );
  res.json({ hotel, tables: sheet });
});

router.post("/tables", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    const op = await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        name: z.string().min(1).max(60).optional(),
        tableNumber: z.string().min(1).max(20).optional(),
        capacity: z.number().int().min(1).max(50).default(4),
      })
      .refine((d) => Boolean(d.name?.trim() || d.tableNumber?.trim()), {
        message: "Table number is required",
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid table details" });

    const count = await DiningTable.countDocuments({ hotelId: req.hotelId });
    if (count >= op.maxTables) {
      return res.status(403).json({
        error: `Plan limit reached (${op.maxTables} tables). Upgrade your plan to add more.`,
      });
    }

    const num = (parsed.data.tableNumber || parsed.data.name).trim();
    const displayName =
      parsed.data.name?.trim() || (/^\d+$/.test(num) ? `Table ${num.padStart(2, "0")}` : num);

    const table = await DiningTable.create({
      hotelId: req.hotelId,
      name: displayName,
      tableNumber: num,
      capacity: parsed.data.capacity,
      qrToken: generateSecureToken(24),
      isActive: true,
    });
    res.status(201).json({ table: { ...table.toObject(), id: String(table._id) } });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not create table" });
  }
});

router.patch("/tables/:id", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const parsed = z
      .object({
        name: z.string().min(1).max(60).optional(),
        tableNumber: z.string().max(20).optional(),
        capacity: z.number().int().min(1).max(50).optional(),
        isActive: z.boolean().optional(),
        regenerateQr: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid update" });

    const updates = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim();
    if (parsed.data.tableNumber !== undefined) updates.tableNumber = parsed.data.tableNumber.trim();
    if (parsed.data.capacity !== undefined) updates.capacity = parsed.data.capacity;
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

router.delete("/tables/:id", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "write");
    const openSession = await TableSession.findOne({
      tableId: req.params.id,
      hotelId: req.hotelId,
      status: { $in: ["open", "bill_requested"] },
    });
    if (openSession) {
      return res.status(400).json({ error: "Close the active table session before deleting." });
    }
    const del = await DiningTable.findOneAndDelete({ _id: req.params.id, hotelId: req.hotelId });
    if (!del) return res.status(404).json({ error: "Table not found" });
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/tables/:id/qr", requireRole(MANAGER_ROLES), async (req, res) => {
  const table = await DiningTable.findOne({ _id: req.params.id, hotelId: req.hotelId }).lean();
  if (!table) return res.status(404).json({ error: "Table not found" });
  const baseUrl = getQrBaseUrl();
  const url = `${baseUrl}/t/${table.qrToken}`;
  const dataUrl = await QRCode.toDataURL(url, { width: 512, margin: 2, errorCorrectionLevel: "M" });
  res.json({
    tableId: String(table._id),
    tableName: table.name,
    tableNumber: table.tableNumber || table.name,
    url,
    dataUrl,
  });
});

// Rich Reports + Analytics + CSV Export
router.get("/reports", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    await assertHotelOperational(req.hotelId, "read");

    const fromDate = req.query.from ? new Date(String(req.query.from)) : new Date(Date.now() - 30 * 86400000);
    const toDate = req.query.to ? new Date(`${String(req.query.to)}T23:59:59.999Z`) : new Date();

    const [orders, orderItems, tables, activeSessions, menuItems, categories] = await Promise.all([
      Order.find({
        hotelId: req.hotelId,
        createdAt: { $gte: fromDate, $lte: toDate },
      })
        .sort({ createdAt: -1 })
        .lean(),
      OrderItem.find({ hotelId: req.hotelId }).lean(),
      DiningTable.find({ hotelId: req.hotelId }).lean(),
      TableSession.find({ hotelId: req.hotelId, status: { $in: ["open", "bill_requested"] } }).lean(),
      MenuItem.find({ hotelId: req.hotelId }).lean(),
      MenuCategory.find({ hotelId: req.hotelId }).lean(),
    ]);

    const tableMap = new Map(tables.map((t) => [String(t._id), t.name]));
    const catNameMap = new Map(categories.map((c) => [String(c._id), c.name]));
    const itemCatMap = new Map(menuItems.map((m) => [String(m._id), catNameMap.get(String(m.categoryId)) || "Uncategorized"]));

    const validOrders = orders.filter((o) => !["rejected", "cancelled"].includes(o.status));
    const cancelledOrders = orders.filter((o) => ["rejected", "cancelled"].includes(o.status));
    const validIds = new Set(validOrders.map((o) => String(o._id)));

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgoMs = now.getTime() - 7 * 86400000;
    const monthStr = todayStr.slice(0, 7);

    let todaySalesPaise = 0;
    let weeklySalesPaise = 0;
    let monthlySalesPaise = 0;
    let totalRevenuePaise = 0;

    let todayOrdersCount = 0;
    let pendingOrdersCount = 0;
    let preparingOrdersCount = 0;
    let completedOrdersCount = 0;

    const paymentMap = new Map();
    const tableStatsMap = new Map();
    const dailyMap = new Map();

    for (const o of orders) {
      const iso = new Date(o.createdAt).toISOString();
      const dayKey = iso.slice(0, 10);
      if (dayKey === todayStr) todayOrdersCount++;
      if (["received", "accepted"].includes(o.status)) pendingOrdersCount++;
      if (o.status === "preparing") preparingOrdersCount++;
      if (["ready", "served", "completed"].includes(o.status)) completedOrdersCount++;

      if (!validIds.has(String(o._id))) continue;

      totalRevenuePaise += o.totalPaise;
      if (dayKey === todayStr) todaySalesPaise += o.totalPaise;
      if (new Date(o.createdAt).getTime() >= weekAgoMs) weeklySalesPaise += o.totalPaise;
      if (iso.startsWith(monthStr)) monthlySalesPaise += o.totalPaise;

      const pm = o.paymentMethod || "counter";
      const curPm = paymentMap.get(pm) || { method: pm, count: 0, revenuePaise: 0 };
      curPm.count++;
      curPm.revenuePaise += o.totalPaise;
      paymentMap.set(pm, curPm);

      const tName = tableMap.get(String(o.tableId)) || "Table";
      const curTbl = tableStatsMap.get(tName) || { tableName: tName, orders: 0, revenuePaise: 0 };
      curTbl.orders++;
      curTbl.revenuePaise += o.totalPaise;
      tableStatsMap.set(tName, curTbl);

      const curDay = dailyMap.get(dayKey) || { date: dayKey, revenuePaise: 0, orders: 0 };
      curDay.revenuePaise += o.totalPaise;
      curDay.orders++;
      dailyMap.set(dayKey, curDay);
    }

    const itemAgg = new Map();
    const catAgg = new Map();
    for (const item of orderItems) {
      if (!validIds.has(String(item.orderId))) continue;
      const cur = itemAgg.get(item.itemName) || { name: item.itemName, quantity: 0, revenuePaise: 0 };
      cur.quantity += item.quantity;
      cur.revenuePaise += item.lineTotalPaise;
      itemAgg.set(item.itemName, cur);

      const cName = itemCatMap.get(String(item.menuItemId)) || "Other";
      const curCat = catAgg.get(cName) || { category: cName, quantity: 0, revenuePaise: 0 };
      curCat.quantity += item.quantity;
      curCat.revenuePaise += item.lineTotalPaise;
      catAgg.set(cName, curCat);
    }

    const topItems = [...itemAgg.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 10);
    const categoryBreakdown = [...catAgg.values()].sort((a, b) => b.revenuePaise - a.revenuePaise);
    const paymentBreakdown = [...paymentMap.values()];
    const tableStats = [...tableStatsMap.values()].sort((a, b) => b.revenuePaise - a.revenuePaise);
    const dailySeries = [...dailyMap.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({ ...d, revenueRupees: Math.round(d.revenuePaise / 100) }));

    const activeTablesCount = activeSessions.length;
    const availableTablesCount = Math.max(
      0,
      tables.filter((t) => t.isActive).length - activeTablesCount
    );

    if (req.query.format === "csv") {
      const esc = (v) => {
        const s = String(v ?? "");
        return s.includes(",") || s.includes('"') || s.includes("\n")
          ? `"${s.replace(/"/g, '""')}"`
          : s;
      };
      const header = "Order Number,Date,Table,Status,Payment Method,Payment Status,Subtotal,Tax,Service Charge,Discount,Total";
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
          esc(((o.discountPaise || 0) / 100).toFixed(2)),
          esc((o.totalPaise / 100).toFixed(2)),
        ].join(",")
      );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="spice-orders-${todayStr}.csv"`);
      return res.send([header, ...rows].join("\n"));
    }

    res.json({
      summary: {
        todayOrdersCount,
        pendingOrdersCount,
        preparingOrdersCount,
        completedOrdersCount,
        cancelledOrdersCount: cancelledOrders.length,
        todaySalesPaise,
        weeklySalesPaise,
        monthlySalesPaise,
        dailySalesPaise: todaySalesPaise,
        totalRevenuePaise,
        totalSalesPaise: totalRevenuePaise,
        orderCount: validOrders.length,
        averageOrderValuePaise: validOrders.length ? Math.round(totalRevenuePaise / validOrders.length) : 0,
        activeTablesCount,
        availableTablesCount,
      },
      topItems,
      categoryBreakdown,
      paymentBreakdown,
      tableStats,
      dailySeries,
      orders: orders.slice(0, 50),
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Encrypted Hotel Razorpay Keys + Test Connection
router.get("/payment-config", requireRole(MANAGER_ROLES), async (req, res) => {
  const cfg = await HotelPaymentConfig.findOne({ hotelId: req.hotelId }).lean();
  res.json({
    configured: Boolean(cfg),
    maskedKeyId: cfg ? maskKeyId(cfg.razorpayKeyId) : null,
    updatedAt: cfg?.updatedAt ?? null,
  });
});

router.put("/payment-config", requireRole(MANAGER_ROLES), async (req, res) => {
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

router.post("/payment-config/test", requireRole(MANAGER_ROLES), async (req, res) => {
  try {
    const cfg = await HotelPaymentConfig.findOne({ hotelId: req.hotelId }).lean();
    if (!cfg) return res.status(400).json({ error: "Save Razorpay keys first." });

    const rzp = new Razorpay({
      key_id: cfg.razorpayKeyId,
      key_secret: decryptSecret(cfg.razorpayKeySecretEnc),
    });
    const order = await rzp.orders.create({
      amount: 100,
      currency: "INR",
      receipt: `test_${Date.now()}`,
    });
    res.json({ ok: true, testOrderId: order.id });
  } catch (err) {
    res.status(400).json({ error: err.error?.description || err.message || "Razorpay test failed" });
  }
});

// Platform Subscription Checkout
router.post("/subscription", requireRole(MANAGER_ROLES), async (req, res) => {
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

router.put("/subscription", requireRole(MANAGER_ROLES), async (req, res) => {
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
