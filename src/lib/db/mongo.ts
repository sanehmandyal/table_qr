import { MongoClient, type Db, type Collection, type Document } from "mongodb";

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  var _mongoInitialized: boolean | undefined;
}

const DB_NAME = process.env.MONGODB_DB_NAME || "tabletap";

export function isMongoConfigured(): boolean {
  const uri = process.env.MONGODB_URI;
  return Boolean(uri && !uri.includes("<username>") && !uri.includes("your-cluster"));
}

async function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri || !isMongoConfigured()) {
    throw new Error("Database not configured. Please add your MONGODB_URI to .env.local.");
  }
  if (!globalThis._mongoClientPromise) {
    const client = new MongoClient(uri);
    globalThis._mongoClientPromise = client.connect();
  }
  return globalThis._mongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  const db = client.db(DB_NAME);

  if (!globalThis._mongoInitialized) {
    globalThis._mongoInitialized = true;
    await ensureIndexesAndSeed(db).catch((err) => {
      console.error("MongoDB init error:", err);
      globalThis._mongoInitialized = false;
    });
  }

  return db;
}

export async function getCollection<T extends Document = Document>(
  name: string
): Promise<Collection<T>> {
  const db = await getDb();
  return db.collection<T>(name);
}

/**
 * Atomic per-hotel sequential order_number generator.
 */
export async function nextHotelOrderNumber(hotelId: string): Promise<number> {
  const counters = await getCollection<{ _id: string; seq: number }>("counters");
  const result = await counters.findOneAndUpdate(
    { _id: `order:${hotelId}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" }
  );
  return result?.seq ?? 1;
}

async function ensureIndexesAndSeed(db: Db) {
  await Promise.all([
    db.collection("hotels").createIndex({ slug: 1 }, { unique: true }),
    db.collection("hotel_staff").createIndex({ email: 1 }, { unique: true }),
    db.collection("hotel_staff").createIndex({ hotel_id: 1 }),
    db.collection("hotel_subscriptions").createIndex({ hotel_id: 1 }, { unique: true }),
    db.collection("hotel_payment_configs").createIndex({ hotel_id: 1 }, { unique: true }),
    db.collection("dining_tables").createIndex({ qr_token: 1 }, { unique: true }),
    db.collection("dining_tables").createIndex({ hotel_id: 1, name: 1 }, { unique: true }),
    db.collection("table_sessions").createIndex({ session_token: 1 }, { unique: true }),
    db.collection("table_sessions").createIndex({ hotel_id: 1, table_id: 1, status: 1 }),
    db.collection("menu_categories").createIndex({ hotel_id: 1, sort_order: 1 }),
    db.collection("menu_items").createIndex({ hotel_id: 1, category_id: 1 }),
    db.collection("orders").createIndex({ hotel_id: 1, order_number: 1 }, { unique: true }),
    db.collection("orders").createIndex({ hotel_id: 1, status: 1, created_at: -1 }),
    db.collection("orders").createIndex({ session_id: 1, created_at: 1 }),
    db.collection("order_items").createIndex({ hotel_id: 1, order_id: 1 }),
    db.collection("waiter_calls").createIndex({ hotel_id: 1, status: 1, created_at: -1 }),
    db.collection("webhook_events").createIndex({ processed_at: 1 }),
    db.collection("audit_logs").createIndex({ hotel_id: 1, created_at: -1 }),
    db.collection("subscription_plans").createIndex({ slug: 1 }, { unique: true }),
  ]);

  const plansCol = db.collection("subscription_plans");
  const defaultPlans = [
    {
      id: "plan_starter",
      name: "Starter",
      slug: "starter",
      description: "For cafes and small eateries getting started with QR ordering.",
      price_monthly_paise: 99900,
      price_yearly_paise: 999000,
      max_tables: 15,
      max_staff: 5,
      trial_days: 14,
      is_active: true,
      created_at: new Date().toISOString(),
    },
    {
      id: "plan_growth",
      name: "Growth",
      slug: "growth",
      description: "For busy restaurants with multiple dining areas and kitchen displays.",
      price_monthly_paise: 249900,
      price_yearly_paise: 2499000,
      max_tables: 50,
      max_staff: 15,
      trial_days: 14,
      is_active: true,
      created_at: new Date().toISOString(),
    },
    {
      id: "plan_enterprise",
      name: "Enterprise",
      slug: "enterprise",
      description: "For large hotels and multi-floor dining venues.",
      price_monthly_paise: 599900,
      price_yearly_paise: 5999000,
      max_tables: 200,
      max_staff: 50,
      trial_days: 14,
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ];

  for (const p of defaultPlans) {
    await plansCol.updateOne({ slug: p.slug }, { $setOnInsert: p }, { upsert: true });
  }
}
