import "server-only";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { LOCATION_COOKIE } from "./config";
import { getDb, getSqlite, schema } from "./db";
import { seedCatalogue } from "./db/seed-core";
import { DEFAULT_RULES, estimateEta, priceCart, type StockInfo } from "./pricing";
import type { CartLine, DeliveryLocation, PricedCart, PricingRules, ProductCard, Store, StoreType } from "./types";

/** Ensure the SQLite database has catalogue rows on first boot. */
function ensureSeeded() {
  seedCatalogue(getSqlite(), { resetCatalogue: false });
}

/** Haversine distance in metres between two WGS-84 coordinates (replaces PostGIS ST_Distance). */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function getLocation(): Promise<DeliveryLocation | null> {
  const raw = (await cookies()).get(LOCATION_COOKIE)?.value;
  if (!raw || raw.length > 2048) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<DeliveryLocation>;
    if (
      typeof parsed?.lat !== "number" ||
      !Number.isFinite(parsed.lat) ||
      parsed.lat < -90 ||
      parsed.lat > 90 ||
      typeof parsed?.lng !== "number" ||
      !Number.isFinite(parsed.lng) ||
      parsed.lng < -180 ||
      parsed.lng > 180 ||
      typeof parsed?.label !== "string"
    ) {
      return null;
    }
    const label = parsed.label.trim().slice(0, 120);
    if (!label) return null;
    const storeId =
      typeof parsed.storeId === "number" && Number.isInteger(parsed.storeId) && parsed.storeId > 0
        ? parsed.storeId
        : null;
    const etaMinutes =
      typeof parsed.etaMinutes === "number" && Number.isFinite(parsed.etaMinutes) && parsed.etaMinutes > 0 && parsed.etaMinutes <= 240
        ? Math.round(parsed.etaMinutes)
        : null;
    const addressId =
      typeof parsed.addressId === "number" && Number.isInteger(parsed.addressId) && parsed.addressId > 0
        ? parsed.addressId
        : null;
    return {
      label,
      lat: parsed.lat,
      lng: parsed.lng,
      storeId,
      etaMinutes,
      addressId,
    };
  } catch {
    return null;
  }
}

export async function resolveLocation(lat: number, lng: number) {
  ensureSeeded();
  const db = getDb();
  const allStores = db.select().from(schema.stores).all();

  const matching: Store[] = allStores
    .map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type as StoreType,
      prep_minutes: s.prepMinutes,
      stress_level: s.stressLevel,
      is_disrupted: Boolean(s.isDisrupted),
      distance_m: haversineMeters(lat, lng, s.lat, s.lng),
      radius_m: s.radiusM,
    }))
    .filter((s) => s.distance_m <= s.radius_m)
    .sort((a, b) => Number(a.type !== "express") - Number(b.type !== "express") || a.distance_m - b.distance_m)
    .map(({ radius_m: _r, ...rest }) => {
      void _r;
      return rest;
    });

  const express = matching.find((s) => s.type === "express" && !s.is_disrupted) ?? null;
  return {
    serviceable: !!express,
    stores: matching,
    store: express,
    etaMinutes: express ? estimateEta(express.prep_minutes, express.stress_level, express.distance_m) : null,
  };
}

export async function getStore(storeId: number) {
  ensureSeeded();
  const db = getDb();
  const s = db.select().from(schema.stores).where(eq(schema.stores.id, storeId)).get();
  if (!s) return null;
  return {
    id: s.id,
    name: s.name,
    type: s.type,
    prep_minutes: s.prepMinutes,
    stress_level: s.stressLevel,
    is_disrupted: Boolean(s.isDisrupted),
  };
}

export async function getRules(): Promise<PricingRules> {
  ensureSeeded();
  const db = getDb();
  const row = db.select().from(schema.pricingRules).where(eq(schema.pricingRules.id, 1)).get();
  if (!row) return DEFAULT_RULES;
  try {
    return JSON.parse(row.rules) as PricingRules;
  } catch {
    return DEFAULT_RULES;
  }
}

export interface Category {
  id: number;
  parent_id: number | null;
  name: string;
  slug: string;
  emoji: string;
  sort: number;
}

export async function getCategories(): Promise<{ top: Category[]; children: Map<number, Category[]> }> {
  ensureSeeded();
  const db = getDb();
  const rows = db.select().from(schema.categories).orderBy(asc(schema.categories.sort), asc(schema.categories.id)).all();
  const all: Category[] = rows.map((c) => ({
    id: c.id,
    parent_id: c.parentId,
    name: c.name,
    slug: c.slug,
    emoji: c.emoji,
    sort: c.sort,
  }));
  const children = new Map<number, Category[]>();
  for (const c of all) {
    if (c.parent_id != null) children.set(c.parent_id, [...(children.get(c.parent_id) ?? []), c]);
  }
  return { top: all.filter((c) => c.parent_id == null), children };
}

/** One card per product: cheapest in-stock variant (falls back to out-of-stock). */
function onePerProduct(cards: ProductCard[]): ProductCard[] {
  const best = new Map<number, ProductCard>();
  for (const c of cards) {
    const cur = best.get(c.productId);
    const better = !cur || (c.stock > 0 && cur.stock <= 0) || (c.stock > 0 === cur.stock > 0 && c.price < cur.price);
    if (better) best.set(c.productId, c);
  }
  return [...best.values()];
}

function queryStoreCards(storeId: number): ProductCard[] {
  ensureSeeded();
  const db = getDb();
  const rows = db
    .select({
      productId: schema.products.id,
      variantId: schema.variants.id,
      name: schema.products.name,
      brand: schema.products.brand,
      unit: schema.variants.unitLabel,
      emoji: schema.products.emoji,
      price: schema.inventory.price,
      mrp: schema.variants.mrp,
      stock: schema.inventory.stock,
      maxPerOrder: schema.inventory.maxPerOrder,
      categoryId: schema.products.categoryId,
    })
    .from(schema.inventory)
    .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
    .innerJoin(schema.products, eq(schema.variants.productId, schema.products.id))
    .where(eq(schema.inventory.storeId, storeId))
    .all();

  return rows.map((r) => ({ ...r, price: Number(r.price), mrp: Number(r.mrp) }));
}

export async function cardsForProducts(storeId: number, productIds: number[]): Promise<ProductCard[]> {
  if (productIds.length === 0) return [];
  const idSet = new Set(productIds);
  const cards = onePerProduct(queryStoreCards(storeId).filter((c) => idSet.has(c.productId)));
  const order = new Map(productIds.map((id, i) => [id, i]));
  return cards.sort((a, b) => (order.get(a.productId) ?? 0) - (order.get(b.productId) ?? 0));
}

export async function categoryProducts(storeId: number, categoryId: number): Promise<ProductCard[]> {
  return onePerProduct(queryStoreCards(storeId).filter((c) => c.categoryId === categoryId)).sort(
    (a, b) => Number(b.stock > 0) - Number(a.stock > 0) || a.name.localeCompare(b.name),
  );
}

export async function railProducts(storeId: number, categoryIds: number[], limit = 12): Promise<ProductCard[]> {
  const catSet = new Set(categoryIds);
  return onePerProduct(queryStoreCards(storeId).filter((c) => c.stock > 0 && catSet.has(c.categoryId))).slice(0, limit);
}

export async function getProduct(storeId: number | null, productId: number) {
  ensureSeeded();
  const db = getDb();
  const product = db.select().from(schema.products).where(eq(schema.products.id, productId)).get();
  if (!product) return null;
  const prodVariants = db.select().from(schema.variants).where(eq(schema.variants.productId, productId)).all();

  let variants: ProductCard[] = [];
  if (storeId) {
    variants = queryStoreCards(storeId)
      .filter((c) => c.productId === productId)
      .sort((a, b) => a.price - b.price);
  }
  const cat = db.select().from(schema.categories).where(eq(schema.categories.id, product.categoryId)).get();
  let attrs: Record<string, unknown> = {};
  try {
    attrs = JSON.parse(product.attributes || "{}");
  } catch {}

  return {
    product: {
      id: product.id,
      name: product.name,
      brand: product.brand,
      description: product.description,
      attributes: attrs,
      emoji: product.emoji,
      category_id: product.categoryId,
      tags: product.tags,
      variants: prodVariants.map((v) => ({ id: v.id, unit_label: v.unitLabel, mrp: v.mrp })),
    },
    variants,
    category: cat
      ? { id: cat.id, name: cat.name, slug: cat.slug, parent_id: cat.parentId }
      : null,
  };
}

export async function similarProducts(storeId: number, categoryId: number, excludeId: number, limit = 8) {
  const cards = await categoryProducts(storeId, categoryId);
  return cards.filter((c) => c.productId !== excludeId && c.stock > 0).slice(0, limit);
}

function sanitizeFtsQuery(raw: string): string {
  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 8);
  if (tokens.length === 0) return "";
  return tokens.map((t) => `"${t}"*`).join(" OR ");
}

/** SQLite FTS5 + LIKE fallback search limited to one store (replaces pg_trgm + tsvector RPC). */
export async function keywordSearch(storeId: number, q: string, offset = 0, limit = 24) {
  ensureSeeded();
  const sqlite = getSqlite();
  const clean = q.trim();
  if (!clean) return { cards: [] as ProductCard[], nextOffset: null };

  const ftsQuery = sanitizeFtsQuery(clean);
  let ids: number[] = [];

  if (ftsQuery) {
    try {
      const rows = sqlite
        .prepare(
          `SELECT p.id as product_id
           FROM products_fts fts
           JOIN products p ON p.id = fts.rowid
           WHERE products_fts MATCH ?
             AND EXISTS (
               SELECT 1 FROM variants v
               JOIN inventory i ON i.variant_id = v.id
               WHERE v.product_id = p.id AND i.store_id = ?
             )
           ORDER BY bm25(products_fts), p.id
           LIMIT ? OFFSET ?`,
        )
        .all(ftsQuery, storeId, limit, offset) as { product_id: number }[];
      ids = rows.map((r) => r.product_id);
    } catch {
      ids = [];
    }
  }

  if (ids.length === 0) {
    const like = `%${clean.toLowerCase()}%`;
    const rows = sqlite
      .prepare(
        `SELECT p.id as product_id
         FROM products p
         WHERE (LOWER(p.name) LIKE ? OR LOWER(p.brand) LIKE ? OR LOWER(p.tags) LIKE ?)
           AND EXISTS (
             SELECT 1 FROM variants v
             JOIN inventory i ON i.variant_id = v.id
             WHERE v.product_id = p.id AND i.store_id = ?
           )
         ORDER BY CASE WHEN LOWER(p.name) LIKE ? THEN 0 ELSE 1 END, p.id
         LIMIT ? OFFSET ?`,
      )
      .all(like, like, like, storeId, `${clean.toLowerCase()}%`, limit, offset) as { product_id: number }[];
    ids = rows.map((r) => r.product_id);
  }

  return {
    cards: await cardsForProducts(storeId, ids),
    nextOffset: ids.length === limit ? offset + limit : null,
  };
}

export async function suggest(q: string): Promise<string[]> {
  ensureSeeded();
  const clean = q.trim().toLowerCase();
  if (clean.length < 2) return [];
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare(
      `SELECT DISTINCT name
       FROM products
       WHERE LOWER(name) LIKE ? OR LOWER(name) LIKE ? OR LOWER(tags) LIKE ?
       ORDER BY CASE WHEN LOWER(name) LIKE ? THEN 0 ELSE 1 END, name
       LIMIT 6`,
    )
    .all(`${clean}%`, `% ${clean}%`, `%${clean}%`, `${clean}%`) as { name: string }[];
  return rows.map((r) => r.name);
}

export async function stockFor(storeId: number, variantIds: number[]): Promise<Map<number, StockInfo>> {
  ensureSeeded();
  const map = new Map<number, StockInfo>();
  if (variantIds.length === 0) return map;
  const db = getDb();
  const rows = db
    .select({
      variantId: schema.variants.id,
      productId: schema.products.id,
      name: schema.products.name,
      unit: schema.variants.unitLabel,
      emoji: schema.products.emoji,
      price: schema.inventory.price,
      mrp: schema.variants.mrp,
      stock: schema.inventory.stock,
      maxPerOrder: schema.inventory.maxPerOrder,
    })
    .from(schema.inventory)
    .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
    .innerJoin(schema.products, eq(schema.variants.productId, schema.products.id))
    .where(and(eq(schema.inventory.storeId, storeId), inArray(schema.inventory.variantId, variantIds)))
    .all();

  for (const r of rows) {
    map.set(r.variantId, {
      ...r,
      price: Number(r.price),
      mrp: Number(r.mrp),
    });
  }
  return map;
}

export async function priceCartAt(
  storeId: number,
  lines: CartLine[],
  opts: { tip?: number; donate?: boolean } = {},
): Promise<PricedCart> {
  const [store, rules, stock] = await Promise.all([
    getStore(storeId),
    getRules(),
    stockFor(
      storeId,
      lines.map((l) => l.variantId),
    ),
  ]);
  const { bill, outcomes, dropped } = priceCart({
    lines,
    stock,
    rules,
    stressLevel: store?.stress_level ?? 0,
    tip: opts.tip,
    donate: opts.donate,
  });
  return { storeId, bill, outcomes, dropped };
}

export async function getHealthStats() {
  ensureSeeded();
  const db = getDb();
  const storeCount = db.select().from(schema.stores).all().length;
  const productCount = db.select().from(schema.products).all().length;
  const inStockCount = db.select().from(schema.inventory).where(gt(schema.inventory.stock, 0)).all().length;
  return { ok: true, engine: "sqlite", stores: storeCount, products: productCount, inStockRows: inStockCount };
}
