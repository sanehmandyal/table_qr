import mongoose from "mongoose";
import { SubscriptionPlan } from "../models/index.js";

let gridFsBucket = null;

export function isMongoConfigured() {
  const uri = process.env.MONGODB_URI;
  return Boolean(uri && !uri.includes("<username>") && !uri.includes("your-cluster"));
}

export async function connectDB() {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is not configured in server/.env");
  }
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    retryReads: true,
    retryWrites: true,
  });

  mongoose.connection.on("error", (err) => {
    console.error("MongoDB connection error (auto-recovering):", err.message);
  });
  gridFsBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: "menu_images",
  });

  await seedDefaultPlans();
  return mongoose.connection;
}

export function getGridFsBucket() {
  if (!gridFsBucket && mongoose.connection.readyState === 1) {
    gridFsBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
      bucketName: "menu_images",
    });
  }
  if (!gridFsBucket) {
    throw new Error("GridFS bucket is not initialized.");
  }
  return gridFsBucket;
}

async function seedDefaultPlans() {
  const defaults = [
    {
      name: "Starter",
      slug: "starter",
      description: "For cafes and small eateries getting started with QR ordering.",
      priceMonthlyPaise: 99900,
      priceYearlyPaise: 999000,
      maxTables: 15,
      maxStaff: 5,
      trialDays: 14,
      isActive: true,
    },
    {
      name: "Growth",
      slug: "growth",
      description: "For busy restaurants with multiple dining areas and kitchen displays.",
      priceMonthlyPaise: 249900,
      priceYearlyPaise: 2499000,
      maxTables: 50,
      maxStaff: 15,
      trialDays: 14,
      isActive: true,
    },
    {
      name: "Enterprise",
      slug: "enterprise",
      description: "For large hotels and multi-floor dining venues.",
      priceMonthlyPaise: 599900,
      priceYearlyPaise: 5999000,
      maxTables: 200,
      maxStaff: 50,
      trialDays: 14,
      isActive: true,
    },
  ];

  for (const plan of defaults) {
    await SubscriptionPlan.updateOne({ slug: plan.slug }, { $setOnInsert: plan }, { upsert: true });
  }
}
