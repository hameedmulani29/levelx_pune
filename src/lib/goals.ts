import "server-only";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema } from "./db";
import { GOAL_BY_ID, matchesDiet } from "./goals-config";
import type { ProductCard } from "./types";

export interface UserGoalRow {
  goalId: string;
  customLabel: string | null;
}

export interface UserPreferencesView {
  diet: "none" | "veg" | "vegan" | "non_veg";
  allergies: string[];
  preferredCategories: string[];
  shoppingFrequency: "daily" | "weekly" | "biweekly" | "monthly";
  onboardingCompleted: boolean;
}

export interface UserProfileBundle {
  goals: UserGoalRow[];
  preferences: UserPreferencesView;
}

function safeJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function getUserProfileBundle(userId: string): UserProfileBundle {
  const db = getDb();
  const goalRows = db
    .select({ goalId: schema.userGoals.goalId, customLabel: schema.userGoals.customLabel })
    .from(schema.userGoals)
    .where(eq(schema.userGoals.userId, userId))
    .all();

  const prefRow = db
    .select()
    .from(schema.userPreferences)
    .where(eq(schema.userPreferences.userId, userId))
    .get();

  return {
    goals: goalRows,
    preferences: {
      diet: (prefRow?.diet as UserPreferencesView["diet"]) ?? "none",
      allergies: safeJsonArray(prefRow?.allergies),
      preferredCategories: safeJsonArray(prefRow?.preferredCategories),
      shoppingFrequency: (prefRow?.shoppingFrequency as UserPreferencesView["shoppingFrequency"]) ?? "weekly",
      onboardingCompleted: Boolean(prefRow?.onboardingCompleted),
    },
  };
}

export function saveUserGoalsAndPreferences(
  userId: string,
  input: {
    goals: { goalId: string; customLabel?: string | null }[];
    preferences: {
      diet?: UserPreferencesView["diet"];
      allergies?: string[];
      preferredCategories?: string[];
      shoppingFrequency?: UserPreferencesView["shoppingFrequency"];
      onboardingCompleted?: boolean;
    };
  },
) {
  const db = getDb();
  const now = new Date().toISOString();

  db.delete(schema.userGoals).where(eq(schema.userGoals.userId, userId)).run();
  const uniqueGoals = [...new Map(input.goals.map((g) => [g.goalId, g])).values()].slice(0, 9);
  for (const g of uniqueGoals) {
    db.insert(schema.userGoals)
      .values({
        userId,
        goalId: g.goalId,
        customLabel: g.customLabel?.trim().slice(0, 80) || null,
        createdAt: now,
      })
      .run();
  }

  const existing = db.select().from(schema.userPreferences).where(eq(schema.userPreferences.userId, userId)).get();
  const diet = input.preferences.diet ?? (existing?.diet as UserPreferencesView["diet"]) ?? "none";
  const allergies = input.preferences.allergies ?? safeJsonArray(existing?.allergies);
  const preferredCategories = input.preferences.preferredCategories ?? safeJsonArray(existing?.preferredCategories);
  const shoppingFrequency =
    input.preferences.shoppingFrequency ?? (existing?.shoppingFrequency as UserPreferencesView["shoppingFrequency"]) ?? "weekly";
  const onboardingCompleted =
    input.preferences.onboardingCompleted !== undefined
      ? input.preferences.onboardingCompleted
      : Boolean(existing?.onboardingCompleted);

  if (existing) {
    db.update(schema.userPreferences)
      .set({
        diet,
        allergies: JSON.stringify(allergies.map((a) => a.trim()).filter(Boolean).slice(0, 20)),
        preferredCategories: JSON.stringify(preferredCategories.slice(0, 20)),
        shoppingFrequency,
        onboardingCompleted,
        updatedAt: now,
      })
      .where(eq(schema.userPreferences.userId, userId))
      .run();
  } else {
    db.insert(schema.userPreferences)
      .values({
        userId,
        diet,
        allergies: JSON.stringify(allergies.map((a) => a.trim()).filter(Boolean).slice(0, 20)),
        preferredCategories: JSON.stringify(preferredCategories.slice(0, 20)),
        shoppingFrequency,
        onboardingCompleted,
        updatedAt: now,
      })
      .run();
  }

  return getUserProfileBundle(userId);
}

export interface GoalRecommendation {
  card: ProductCard;
  reason: string;
}

/**
 * Deterministic SQLite-grounded recommendations ranked by user goals, diet/allergies, and optional price ceiling.
 * Zero invented products or prices.
 */
export function recommendForGoals(
  storeId: number,
  bundle: UserProfileBundle,
  opts: { maxPrice?: number; limit?: number } = {},
): GoalRecommendation[] {
  const db = getDb();
  const limit = opts.limit ?? 12;

  const keywords = new Set<string>();
  const goalLabels: Record<string, string> = {};
  for (const g of bundle.goals) {
    const def = GOAL_BY_ID.get(g.goalId);
    if (!def) continue;
    for (const kw of def.keywords) {
      keywords.add(kw);
      goalLabels[kw] = def.label;
    }
  }

  const preferredLower = new Set(bundle.preferences.preferredCategories.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const cats = db.select().from(schema.categories).all();
  const catById = new Map(cats.map((c) => [c.id, c]));

  const rows = db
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
    .where(eq(schema.inventory.storeId, storeId))
    .all();

  const bestByProduct = new Map<number, { card: ProductCard; score: number; reason: string }>();

  for (const r of rows) {
    if (r.stock <= 0 || r.price <= 0) continue;
    if (opts.maxPrice != null && r.price > opts.maxPrice) continue;
    if (!matchesDiet({ name: r.name, brand: r.brand, tags: r.tags }, bundle.preferences.diet, bundle.preferences.allergies)) {
      continue;
    }

    const subCat = catById.get(r.categoryId);
    const topCat = subCat?.parentId ? catById.get(subCat.parentId) : subCat;
    const isPrefCat =
      (subCat && preferredLower.has(subCat.name.toLowerCase())) ||
      (topCat && preferredLower.has(topCat.name.toLowerCase()));

    const text = `${r.name} ${r.brand} ${r.tags}`.toLowerCase();
    let score = 0;
    let matchedGoal: string | null = null;
    for (const kw of keywords) {
      if (text.includes(kw)) {
        score += 3;
        if (!matchedGoal) matchedGoal = goalLabels[kw];
      }
    }
    if (isPrefCat) score += 2.5;
    const discountPct = r.mrp > r.price ? Math.round(((r.mrp - r.price) / r.mrp) * 100) : 0;
    if (discountPct > 0) score += 1 + Math.min(2, discountPct / 10);
    if (r.price <= 100) score += 0.5;

    if ((keywords.size > 0 || preferredLower.size > 0) && score < 2) continue;

    const card: ProductCard = {
      productId: r.productId,
      variantId: r.variantId,
      name: r.name,
      brand: r.brand,
      unit: r.unit,
      emoji: r.emoji,
      price: Number(r.price),
      mrp: Number(r.mrp),
      stock: r.stock,
      maxPerOrder: r.maxPerOrder,
      categoryId: r.categoryId,
    };

    const reason = matchedGoal
      ? discountPct > 0
        ? `Matches "${matchedGoal}" · ${discountPct}% off`
        : `Matches "${matchedGoal}"`
      : isPrefCat
        ? `From preferred ${topCat?.name ?? "category"}`
        : discountPct > 0
          ? `Everyday pick · ${discountPct}% off`
          : "In stock at your store";

    const prev = bestByProduct.get(r.productId);
    if (!prev || score > prev.score || (score === prev.score && card.price < prev.card.price)) {
      bestByProduct.set(r.productId, { card, score, reason });
    }
  }

  return [...bestByProduct.values()]
    .sort((a, b) => b.score - a.score || a.card.price - b.card.price)
    .slice(0, limit)
    .map(({ card, reason }) => ({ card, reason }));
}

export function getAffordablePicks(storeId: number, maxPrice = 99, limit = 10, bundle?: UserProfileBundle): ProductCard[] {
  const db = getDb();
  const rows = db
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
    .where(eq(schema.inventory.storeId, storeId))
    .all();

  const best = new Map<number, ProductCard>();
  for (const r of rows) {
    if (r.stock <= 0 || r.price > maxPrice) continue;
    if (
      bundle &&
      !matchesDiet({ name: r.name, brand: r.brand, tags: r.tags }, bundle.preferences.diet, bundle.preferences.allergies)
    ) {
      continue;
    }
    const card: ProductCard = {
      productId: r.productId,
      variantId: r.variantId,
      name: r.name,
      brand: r.brand,
      unit: r.unit,
      emoji: r.emoji,
      price: Number(r.price),
      mrp: Number(r.mrp),
      stock: r.stock,
      maxPerOrder: r.maxPerOrder,
      categoryId: r.categoryId,
    };
    const prev = best.get(r.productId);
    const curDisc = card.mrp > card.price ? (card.mrp - card.price) / card.mrp : 0;
    const prevDisc = prev && prev.mrp > prev.price ? (prev.mrp - prev.price) / prev.mrp : -1;
    if (!prev || curDisc > prevDisc || (curDisc === prevDisc && card.price < prev.price)) {
      best.set(r.productId, card);
    }
  }

  return [...best.values()]
    .sort((a, b) => {
      const da = a.mrp > a.price ? (a.mrp - a.price) / a.mrp : 0;
      const dbPct = b.mrp > b.price ? (b.mrp - b.price) / b.mrp : 0;
      return dbPct - da || a.price - b.price;
    })
    .slice(0, limit);
}

export function getRecentlyPurchasedCards(userId: string, storeId: number, limit = 8): ProductCard[] {
  const db = getDb();
  const hist = db
    .select({ productId: schema.purchaseHistory.productId })
    .from(schema.purchaseHistory)
    .innerJoin(schema.orders, eq(schema.purchaseHistory.orderId, schema.orders.id))
    .where(and(eq(schema.purchaseHistory.userId, userId), ne(schema.orders.status, "cancelled")))
    .orderBy(desc(schema.purchaseHistory.purchasedAt))
    .all();
  const ids = [...new Set(hist.map((h) => h.productId))].slice(0, limit * 2);
  if (ids.length === 0) return [];

  const rows = db
    .select({
      productId: schema.products.id,
      variantId: schema.variants.id,
      name: schema.products.name,
      brand: schema.products.brand,
      unit: schema.variants.unitLabel,
      emoji: schema.products.emoji,
      categoryId: schema.products.categoryId,
      price: schema.inventory.price,
      mrp: schema.variants.mrp,
      stock: schema.inventory.stock,
      maxPerOrder: schema.inventory.maxPerOrder,
    })
    .from(schema.inventory)
    .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
    .innerJoin(schema.products, eq(schema.variants.productId, schema.products.id))
    .where(eq(schema.inventory.storeId, storeId))
    .all()
    .filter((r) => r.stock > 0 && r.price > 0 && ids.includes(r.productId));

  const map = new Map<number, ProductCard>();
  for (const r of rows) {
    const prev = map.get(r.productId);
    if (!prev || r.price < prev.price) {
      map.set(r.productId, {
        productId: r.productId,
        variantId: r.variantId,
        name: r.name,
        brand: r.brand,
        unit: r.unit,
        emoji: r.emoji,
        price: Number(r.price),
        mrp: Number(r.mrp),
        stock: r.stock,
        maxPerOrder: r.maxPerOrder,
        categoryId: r.categoryId,
      });
    }
  }
  return ids.map((id) => map.get(id)).filter((c): c is ProductCard => Boolean(c)).slice(0, limit);
}

export function getProductsByCategoryNames(storeId: number, topNames: string[], limit = 10): ProductCard[] {
  const db = getDb();
  const topCats = db.select().from(schema.categories).all().filter((c) => c.parentId === null && topNames.includes(c.name));
  const topIds = topCats.map((c) => c.id);
  if (topIds.length === 0) return [];
  const subIds = db
    .select({ id: schema.categories.id })
    .from(schema.categories)
    .where(inArray(schema.categories.parentId, topIds))
    .all()
    .map((c) => c.id);
  if (subIds.length === 0) return [];

  const rows = db
    .select({
      productId: schema.products.id,
      variantId: schema.variants.id,
      name: schema.products.name,
      brand: schema.products.brand,
      unit: schema.variants.unitLabel,
      emoji: schema.products.emoji,
      categoryId: schema.products.categoryId,
      price: schema.inventory.price,
      mrp: schema.variants.mrp,
      stock: schema.inventory.stock,
      maxPerOrder: schema.inventory.maxPerOrder,
    })
    .from(schema.inventory)
    .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
    .innerJoin(schema.products, eq(schema.variants.productId, schema.products.id))
    .where(eq(schema.inventory.storeId, storeId))
    .all()
    .filter((r) => r.stock > 0 && subIds.includes(r.categoryId));

  const seen = new Set<number>();
  const out: ProductCard[] = [];
  for (const r of rows) {
    if (seen.has(r.productId)) continue;
    seen.add(r.productId);
    out.push({
      productId: r.productId,
      variantId: r.variantId,
      name: r.name,
      brand: r.brand,
      unit: r.unit,
      emoji: r.emoji,
      price: Number(r.price),
      mrp: Number(r.mrp),
      stock: r.stock,
      maxPerOrder: r.maxPerOrder,
      categoryId: r.categoryId,
    });
    if (out.length >= limit) break;
  }
  return out;
}
