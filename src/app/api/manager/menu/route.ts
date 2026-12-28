import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { requireRole, assertHotelOperational, AuthError } from "@/lib/auth/session";
import { getCollection } from "@/lib/db/mongo";
import { verifySameOrigin } from "@/lib/security/csrf";

const createCategorySchema = z.object({
  type: z.literal("category"),
  name: z.string().min(1).max(80),
  sortOrder: z.number().int().min(0).max(999).default(0),
});

const createItemSchema = z.object({
  type: z.literal("item"),
  categoryId: z.string().min(1),
  name: z.string().min(1).max(120),
  description: z.string().max(400).optional().nullable(),
  basePricePaise: z.number().int().min(0).max(10_000_000),
  dietary: z.enum(["veg", "non_veg", "vegan", "egg"]).default("veg"),
  imageUrl: z.string().max(500).optional().nullable().or(z.literal("")),
  variants: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        priceDeltaPaise: z.number().int().min(-1_000_000).max(1_000_000),
      })
    )
    .max(20)
    .optional(),
  addons: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        pricePaise: z.number().int().min(0).max(1_000_000),
      })
    )
    .max(20)
    .optional(),
});

const postSchema = z.discriminatedUnion("type", [createCategorySchema, createItemSchema]);

export async function GET() {
  try {
    const ctx = await requireRole(["hotel_manager", "kitchen_staff"]);
    const hotelId = ctx.staff.hotel_id!;

    const [catCol, itemCol, varCol, addonCol] = await Promise.all([
      getCollection("menu_categories"),
      getCollection("menu_items"),
      getCollection("menu_variants"),
      getCollection("menu_addons"),
    ]);

    const [categories, items, variants, addons] = await Promise.all([
      catCol.find({ hotel_id: hotelId }).sort({ sort_order: 1 }).toArray(),
      itemCol.find({ hotel_id: hotelId }).sort({ sort_order: 1 }).toArray(),
      varCol.find({ hotel_id: hotelId }).toArray(),
      addonCol.find({ hotel_id: hotelId }).toArray(),
    ]);

    const itemsWithExtras = items.map((item) => ({
      ...item,
      variants: variants.filter((v) => v.item_id === item.id),
      addons: addons.filter((a) => a.item_id === item.id),
    }));

    return NextResponse.json({ categories, items: itemsWithExtras });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load menu" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ctx = await requireRole(["hotel_manager"]);
    const hotelId = ctx.staff.hotel_id!;
    await assertHotelOperational(hotelId, "write");

    const body = await request.json().catch(() => null);
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid menu payload" },
        { status: 400 }
      );
    }

    if (parsed.data.type === "category") {
      const catCol = await getCollection("menu_categories");
      const category = {
        id: crypto.randomUUID(),
        hotel_id: hotelId,
        name: parsed.data.name.trim(),
        sort_order: parsed.data.sortOrder,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      await catCol.insertOne(category);
      return NextResponse.json({ category }, { status: 201 });
    }

    const [catCol, itemCol, varCol, addonCol] = await Promise.all([
      getCollection("menu_categories"),
      getCollection("menu_items"),
      getCollection("menu_variants"),
      getCollection("menu_addons"),
    ]);

    const cat = await catCol.findOne({ id: parsed.data.categoryId, hotel_id: hotelId });
    if (!cat) {
      return NextResponse.json({ error: "Category not found in your hotel" }, { status: 404 });
    }

    const now = new Date().toISOString();
    const item = {
      id: crypto.randomUUID(),
      hotel_id: hotelId,
      category_id: cat.id,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      base_price_paise: parsed.data.basePricePaise,
      dietary: parsed.data.dietary,
      image_url: parsed.data.imageUrl || null,
      is_available: true,
      sort_order: 0,
      created_at: now,
      updated_at: now,
    };

    await itemCol.insertOne(item);

    if (parsed.data.variants?.length) {
      await varCol.insertMany(
        parsed.data.variants.map((v) => ({
          id: crypto.randomUUID(),
          hotel_id: hotelId,
          item_id: item.id,
          name: v.name.trim(),
          price_delta_paise: v.priceDeltaPaise,
          is_available: true,
        }))
      );
    }

    if (parsed.data.addons?.length) {
      await addonCol.insertMany(
        parsed.data.addons.map((a) => ({
          id: crypto.randomUUID(),
          hotel_id: hotelId,
          item_id: item.id,
          name: a.name.trim(),
          price_paise: a.pricePaise,
          is_available: true,
        }))
      );
    }

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
