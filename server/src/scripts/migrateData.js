import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import { connectDB } from "../config/db.js";
import {
  DiningTable,
  Hotel,
  HotelStaff,
  HotelSubscription,
  MenuCategory,
  MenuItem,
  SubscriptionPlan,
} from "../models/index.js";

/**
 * Migrates exported JSON data (e.g., from Supabase/Postgres) into MongoDB Atlas.
 * Usage: node src/scripts/migrateData.js [path/to/export.json]
 */
async function runMigration() {
  await connectDB();
  const filePath = process.argv[2] || path.join(process.cwd(), "migration-data.json");

  let raw;
  try {
    raw = await fs.readFile(filePath, "utf8");
  } catch {
    console.log(`No ${filePath} found. Default SubscriptionPlans are seeded and ready.`);
    process.exit(0);
  }

  const data = JSON.parse(raw);
  const hotelIdMap = new Map();
  const catIdMap = new Map();

  for (const h of data.hotels || []) {
    const doc = await Hotel.findOneAndUpdate(
      { slug: h.slug },
      {
        name: h.name,
        slug: h.slug,
        status: h.status || "active",
        email: h.email,
        phone: h.phone || null,
        currency: h.currency || "INR",
        taxPercent: Number(h.tax_percent ?? 5),
        serviceChargePercent: Number(h.service_charge_percent ?? 0),
        onlinePaymentEnabled: Boolean(h.online_payment_enabled),
      },
      { upsert: true, new: true }
    );
    hotelIdMap.set(h.id, doc._id);
  }

  for (const s of data.hotel_staff || []) {
    const mappedHotelId = s.hotel_id ? hotelIdMap.get(s.hotel_id) : null;
    const passwordHash = s.password_hash || (await bcrypt.hash("ChangeMe123!", 12));
    await HotelStaff.updateOne(
      { email: s.email.toLowerCase() },
      {
        $setOnInsert: {
          hotelId: mappedHotelId,
          role: s.role,
          fullName: s.full_name,
          email: s.email.toLowerCase(),
          passwordHash,
          isActive: s.is_active !== false,
        },
      },
      { upsert: true }
    );
  }

  const starterPlan = await SubscriptionPlan.findOne({ slug: "starter" });
  for (const sub of data.hotel_subscriptions || []) {
    const mappedHotelId = hotelIdMap.get(sub.hotel_id);
    if (!mappedHotelId || !starterPlan) continue;
    await HotelSubscription.updateOne(
      { hotelId: mappedHotelId },
      {
        hotelId: mappedHotelId,
        planId: starterPlan._id,
        status: sub.status || "trialing",
        billingCycle: sub.billing_cycle || "monthly",
        currentPeriodEnd: sub.current_period_end ? new Date(sub.current_period_end) : new Date(Date.now() + 14 * 86400000),
      },
      { upsert: true }
    );
  }

  for (const c of data.menu_categories || []) {
    const mappedHotelId = hotelIdMap.get(c.hotel_id);
    if (!mappedHotelId) continue;
    const doc = await MenuCategory.create({
      hotelId: mappedHotelId,
      name: c.name,
      sortOrder: c.sort_order || 0,
      isActive: c.is_active !== false,
    });
    catIdMap.set(c.id, doc._id);
  }

  for (const i of data.menu_items || []) {
    const mappedHotelId = hotelIdMap.get(i.hotel_id);
    const mappedCatId = catIdMap.get(i.category_id);
    if (!mappedHotelId || !mappedCatId) continue;
    await MenuItem.create({
      hotelId: mappedHotelId,
      categoryId: mappedCatId,
      name: i.name,
      description: i.description || null,
      basePricePaise: i.base_price_paise,
      dietary: i.dietary || "veg",
      imageUrl: i.image_url || null,
      isAvailable: i.is_available !== false,
    });
  }

  for (const t of data.dining_tables || []) {
    const mappedHotelId = hotelIdMap.get(t.hotel_id);
    if (!mappedHotelId) continue;
    await DiningTable.updateOne(
      { qrToken: t.qr_token },
      {
        $setOnInsert: {
          hotelId: mappedHotelId,
          name: t.name,
          qrToken: t.qr_token,
          isActive: t.is_active !== false,
        },
      },
      { upsert: true }
    );
  }

  console.log("Migration completed cleanly.");
  process.exit(0);
}

runMigration().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
