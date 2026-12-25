import "server-only";
import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSqlite, schema } from "../db";
import { getUserProfileBundle } from "../goals";
import { matchesDiet } from "../goals-config";
import type { ProductCard } from "../types";

export const FEEDBACK_TYPES = [
  "not_interested",
  "irrelevant",
  "too_expensive",
  "wrong_category",
  "dietary_mismatch",
  "already_purchased",
  "prefer_alternative",
] as const;

export const FeedbackTypeSchema = z.enum(FEEDBACK_TYPES);
export type FeedbackType = z.infer<typeof FeedbackTypeSchema>;

export const FEEDBACK_LABELS: Record<FeedbackType, string> = {
  not_interested: "Not interested",
  irrelevant: "Not relevant to me",
  too_expensive: "Too expensive",
  wrong_category: "Wrong category",
  dietary_mismatch: "Dietary mismatch",
  already_purchased: "Already purchased",
  prefer_alternative: "Prefer an alternative",
};

export interface RecommendationFeedbackRow {
  id: number;
  productId: number;
  variantId: number | null;
  feedbackType: FeedbackType;
  reason: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  /** Enriched catalog display metadata (nullable if product was removed). */
  productName: string;
  brand: string;
  unit: string | null;
  emoji: string;
  /** Whether this feedback hard-excludes the product or soft-penalizes its ranking. */
  effect: "excluded" | "deprioritized";
  /** Whether the product record still exists in the catalog. */
  productExists: boolean;
}

export interface ActiveFeedbackEntry {
  feedbackType: FeedbackType;
  categoryId: number | null;
  reason: string | null;
}

export interface AlternativeRecommendation {
  card: ProductCard;
  reason: string;
  cheaperBy: number | null;
}

/**
 * Create or update active feedback for a user + product inside a transaction.
 * Deactivates any previous active row first so history is preserved and
 * unique partial index `rec_feedback_active_uidx` is always satisfied.
 */
export function upsertFeedback(
  userId: string,
  input: {
    productId: number;
    variantId?: number | null;
    feedbackType: FeedbackType;
    reason?: string | null;
  },
): RecommendationFeedbackRow {
  const db = getDb();
  const product = db
    .select({ id: schema.products.id })
    .from(schema.products)
    .where(eq(schema.products.id, input.productId))
    .get();
  if (!product) {
    throw new Error("product_not_found");
  }

  if (input.variantId != null) {
    const variant = db
      .select({ id: schema.variants.id, productId: schema.variants.productId })
      .from(schema.variants)
      .where(eq(schema.variants.id, input.variantId))
      .get();
    if (!variant || variant.productId !== input.productId) {
      throw new Error("invalid_variant");
    }
  }

  const sqlite = getSqlite();
  const now = new Date().toISOString();
  const cleanReason = input.reason?.trim().slice(0, 160) || null;

  const tx = sqlite.transaction(() => {
    sqlite
      .prepare(`UPDATE recommendation_feedback SET active = 0, updated_at = ? WHERE user_id = ? AND product_id = ? AND active = 1`)
      .run(now, userId, input.productId);

    const info = sqlite
      .prepare(
        `INSERT INTO recommendation_feedback (user_id, product_id, variant_id, feedback_type, reason, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(userId, input.productId, input.variantId ?? null, input.feedbackType, cleanReason, now, now);

    return {
      id: Number(info.lastInsertRowid),
      productId: input.productId,
      variantId: input.variantId ?? null,
      feedbackType: input.feedbackType,
      reason: cleanReason,
      active: true,
      createdAt: now,
      updatedAt: now,
      productName: "",
      brand: "",
      unit: null,
      emoji: "🛒",
      effect: (
        input.feedbackType === "not_interested" ||
        input.feedbackType === "irrelevant" ||
        input.feedbackType === "dietary_mismatch"
          ? "excluded"
          : "deprioritized"
      ) as "excluded" | "deprioritized",
      productExists: true,
    };
  });

  return tx.immediate();
}

/** Reverse/undo active feedback for a user + product (preserves history row with active = 0). */
export function undoFeedback(userId: string, productId: number): boolean {
  const sqlite = getSqlite();
  const now = new Date().toISOString();
  const res = sqlite
    .prepare(`UPDATE recommendation_feedback SET active = 0, updated_at = ? WHERE user_id = ? AND product_id = ? AND active = 1`)
    .run(now, userId, productId);
  return res.changes > 0;
}

/** Reverse/undo all active feedback for `userId` (preserves history rows with active = 0). */
export function restoreAllFeedback(userId: string): number {
  const sqlite = getSqlite();
  const now = new Date().toISOString();
  const res = sqlite
    .prepare(`UPDATE recommendation_feedback SET active = 0, updated_at = ? WHERE user_id = ? AND active = 1`)
    .run(now, userId);
  return res.changes;
}

/** List all active feedback records owned strictly by `userId`, enriched with catalog metadata. */
export function listUserFeedback(userId: string, limit = 100): RecommendationFeedbackRow[] {
  const db = getDb();
  const rows = db
    .select({
      id: schema.recommendationFeedback.id,
      productId: schema.recommendationFeedback.productId,
      variantId: schema.recommendationFeedback.variantId,
      feedbackType: schema.recommendationFeedback.feedbackType,
      reason: schema.recommendationFeedback.reason,
      active: schema.recommendationFeedback.active,
      createdAt: schema.recommendationFeedback.createdAt,
      updatedAt: schema.recommendationFeedback.updatedAt,
      productName: schema.products.name,
      brand: schema.products.brand,
      emoji: schema.products.emoji,
      unit: schema.variants.unitLabel,
    })
    .from(schema.recommendationFeedback)
    .leftJoin(schema.products, eq(schema.recommendationFeedback.productId, schema.products.id))
    .leftJoin(schema.variants, eq(schema.recommendationFeedback.variantId, schema.variants.id))
    .where(and(eq(schema.recommendationFeedback.userId, userId), eq(schema.recommendationFeedback.active, true)))
    .orderBy(desc(schema.recommendationFeedback.updatedAt))
    .limit(Math.min(200, Math.max(1, limit)))
    .all();

  return rows.map((r) => {
    const ft = r.feedbackType as FeedbackType;
    const isHardExclude = ft === "not_interested" || ft === "irrelevant" || ft === "dietary_mismatch";
    return {
      id: r.id,
      productId: r.productId,
      variantId: r.variantId,
      feedbackType: ft,
      reason: r.reason,
      active: Boolean(r.active),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      productName: r.productName ?? "Unavailable product",
      brand: r.brand ?? "",
      unit: r.unit ?? null,
      emoji: r.emoji ?? "🛒",
      effect: isHardExclude ? "excluded" : "deprioritized",
      productExists: Boolean(r.productName),
    };
  });
}

/** Map of productId -> active feedback entry for the recommendation scoring adjustment layer. */
export function getActiveFeedbackMap(userId: string): Map<number, ActiveFeedbackEntry> {
  const db = getDb();
  const rows = db
    .select({
      productId: schema.recommendationFeedback.productId,
      feedbackType: schema.recommendationFeedback.feedbackType,
      reason: schema.recommendationFeedback.reason,
      categoryId: schema.products.categoryId,
    })
    .from(schema.recommendationFeedback)
    .leftJoin(schema.products, eq(schema.recommendationFeedback.productId, schema.products.id))
    .where(and(eq(schema.recommendationFeedback.userId, userId), eq(schema.recommendationFeedback.active, true)))
    .all();

  const map = new Map<number, ActiveFeedbackEntry>();
  for (const r of rows) {
    const parsed = FeedbackTypeSchema.safeParse(r.feedbackType);
    if (!parsed.success) continue;
    map.set(r.productId, {
      feedbackType: parsed.data,
      categoryId: r.categoryId ?? null,
      reason: r.reason,
    });
  }
  return map;
}

/**
 * Find real, in-stock catalog alternatives for a product.
 * - Matches same subcategory first (falls back to same top-level category).
 * - Honors user diet/allergy exclusions and excludes any product with negative active feedback.
 * - Never fabricates products, prices, or stock.
 */
export function findAlternativesForProduct(
  storeId: number,
  userId: string | null,
  productId: number,
  opts: { limit?: number; preferCheaper?: boolean } = {},
): { originalName: string; originalPrice: number | null; alternatives: AlternativeRecommendation[] } | null {
  const db = getDb();
  const limit = Math.min(10, Math.max(1, opts.limit ?? 5));

  const original = db
    .select({
      id: schema.products.id,
      name: schema.products.name,
      categoryId: schema.products.categoryId,
    })
    .from(schema.products)
    .where(eq(schema.products.id, productId))
    .get();
  if (!original) return null;

  const originalPrices = db
    .select({ price: schema.inventory.price })
    .from(schema.inventory)
    .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
    .where(and(eq(schema.inventory.storeId, storeId), eq(schema.variants.productId, productId)))
    .all()
    .map((r) => Number(r.price))
    .filter((p) => p > 0);
  const originalPrice = originalPrices.length > 0 ? Math.min(...originalPrices) : null;

  const profile = userId ? getUserProfileBundle(userId) : null;
  const feedbackMap = userId ? getActiveFeedbackMap(userId) : new Map<number, ActiveFeedbackEntry>();
  const excludedIds = new Set<number>([productId]);
  for (const [pid, fb] of feedbackMap.entries()) {
    if (fb.feedbackType === "not_interested" || fb.feedbackType === "irrelevant" || fb.feedbackType === "dietary_mismatch") {
      excludedIds.add(pid);
    }
  }

  const allCats = db.select().from(schema.categories).all();
  const catById = new Map(allCats.map((c) => [c.id, c]));
  const subCat = catById.get(original.categoryId);
  const topCatId = subCat?.parentId ?? subCat?.id ?? original.categoryId;

  const candidates = db
    .select({
      productId: schema.products.id,
      variantId: schema.variants.id,
      name: schema.products.name,
      brand: schema.products.brand,
      unit: schema.variants.unitLabel,
      emoji: schema.products.emoji,
      tags: schema.products.tags,
      categoryId: schema.products.categoryId,
      price: schema.inventory.price,
      mrp: schema.variants.mrp,
      stock: schema.inventory.stock,
      maxPerOrder: schema.inventory.maxPerOrder,
    })
    .from(schema.inventory)
    .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
    .innerJoin(schema.products, eq(schema.variants.productId, schema.products.id))
    .where(and(eq(schema.inventory.storeId, storeId), ne(schema.products.id, productId)))
    .all();

  const bestByProduct = new Map<number, { card: ProductCard; sameSub: boolean; cheaperBy: number | null }>();
  for (const r of candidates) {
    if (r.stock <= 0 || r.price <= 0) continue;
    if (excludedIds.has(r.productId)) continue;
    const rCat = catById.get(r.categoryId);
    const rTopId = rCat?.parentId ?? rCat?.id;
    const sameSub = r.categoryId === original.categoryId;
    if (!sameSub && rTopId !== topCatId) continue;

    if (
      profile &&
      !matchesDiet({ name: r.name, brand: r.brand, tags: r.tags }, profile.preferences.diet, profile.preferences.allergies)
    ) {
      continue;
    }

    const price = Number(r.price);
    const cheaperBy = originalPrice != null && price < originalPrice ? Math.round((originalPrice - price) * 100) / 100 : null;
    const prev = bestByProduct.get(r.productId);
    if (!prev || (sameSub && !prev.sameSub) || (sameSub === prev.sameSub && price < prev.card.price)) {
      bestByProduct.set(r.productId, {
        card: {
          productId: r.productId,
          variantId: r.variantId,
          name: r.name,
          brand: r.brand,
          unit: r.unit,
          emoji: r.emoji,
          price,
          mrp: Number(r.mrp),
          stock: r.stock,
          maxPerOrder: r.maxPerOrder,
          categoryId: r.categoryId,
        },
        sameSub,
        cheaperBy,
      });
    }
  }

  const ranked = [...bestByProduct.values()]
    .sort((a, b) => {
      if (opts.preferCheaper) {
        const aCheaper = a.cheaperBy != null ? 1 : 0;
        const bCheaper = b.cheaperBy != null ? 1 : 0;
        if (bCheaper !== aCheaper) return bCheaper - aCheaper;
        if (a.card.price !== b.card.price) return a.card.price - b.card.price;
      }
      if (a.sameSub !== b.sameSub) return Number(b.sameSub) - Number(a.sameSub);
      return a.card.price - b.card.price;
    })
    .slice(0, limit);

  return {
    originalName: original.name,
    originalPrice,
    alternatives: ranked.map(({ card, sameSub, cheaperBy }) => ({
      card,
      cheaperBy,
      reason:
        cheaperBy != null
          ? `₹${cheaperBy} less than ${original.name} · in stock${sameSub ? " in the same category" : ""}`
          : sameSub
            ? `In-stock alternative in ${subCat?.name ?? "the same category"}`
            : "In-stock alternative in a related category",
    })),
  };
}
