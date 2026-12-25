import "server-only";
import { and, desc, eq, ne } from "drizzle-orm";
import { getBudgetSummary } from "../budget";
import { getDb, schema } from "../db";
import { getUserProfileBundle, type UserProfileBundle } from "../goals";
import { deriveItemPriceTarget, RECOMMENDATION_LIMITS } from "./config";
import { getActiveFeedbackMap } from "./feedback";
import {
  scoreAndRankProducts,
  type CandidateProduct,
  type PurchaseSignalSummary,
  type RecommendationSignals,
  type ScoredRecommendation,
} from "./scoring";

export type { ScoredRecommendation, CandidateProduct, PurchaseSignalSummary, RecommendationSignals };

export interface RecommendationSection {
  id: "recommended_for_you" | "based_on_goals" | "within_budget" | "you_may_want_again";
  title: string;
  subtitle: string;
  seeAllHref: string;
  personalized: boolean;
  items: ScoredRecommendation[];
}

export interface RecommendationsPayload {
  storeId: number;
  personalized: boolean;
  hasGoals: boolean;
  hasPreferredCategories: boolean;
  hasBudget: boolean;
  hasPurchaseHistory: boolean;
  budgetContext: {
    configured: boolean;
    period: "weekly" | "monthly" | null;
    remaining: number | null;
    itemPriceTarget: number;
    hardCeiling: number;
    isExhausted: boolean;
  };
  sections: RecommendationSection[];
}

/**
 * Load all valid (non-cancelled) purchase history signals for a user.
 * Cancelled orders are preserved for audit in `purchase_history`, so we MUST join
 * `orders` and exclude `status = 'cancelled'`.
 */
export function getUserPurchaseSignals(userId: string): PurchaseSignalSummary {
  const db = getDb();
  const cats = db.select().from(schema.categories).all();
  const catById = new Map(cats.map((c) => [c.id, c]));

  const rows = db
    .select({
      productId: schema.purchaseHistory.productId,
      categoryId: schema.purchaseHistory.categoryId,
      qty: schema.purchaseHistory.qty,
      purchasedAt: schema.purchaseHistory.purchasedAt,
    })
    .from(schema.purchaseHistory)
    .innerJoin(schema.orders, eq(schema.purchaseHistory.orderId, schema.orders.id))
    .where(and(eq(schema.purchaseHistory.userId, userId), ne(schema.orders.status, "cancelled")))
    .orderBy(desc(schema.purchaseHistory.purchasedAt))
    .all();

  const productCounts = new Map<number, number>();
  const productLastPurchasedAt = new Map<number, string>();
  const topCategoryCounts = new Map<string, number>();
  const recentSet = new Set<number>();

  for (const r of rows) {
    productCounts.set(r.productId, (productCounts.get(r.productId) ?? 0) + 1);
    if (!productLastPurchasedAt.has(r.productId)) {
      productLastPurchasedAt.set(r.productId, r.purchasedAt);
    }
    const sub = catById.get(r.categoryId);
    const top = sub?.parentId ? catById.get(sub.parentId) : sub;
    if (top?.name) {
      const key = top.name.toLowerCase();
      topCategoryCounts.set(key, (topCategoryCounts.get(key) ?? 0) + 1);
    }
    if (recentSet.size < 40) {
      recentSet.add(r.productId);
    }
  }

  return {
    productCounts,
    productLastPurchasedAt,
    topCategoryCounts,
    totalValidPurchases: rows.length,
    recentProductIds: [...recentSet],
  };
}

function emptyPurchaseSignals(): PurchaseSignalSummary {
  return {
    productCounts: new Map(),
    productLastPurchasedAt: new Map(),
    topCategoryCounts: new Map(),
    totalValidPurchases: 0,
    recentProductIds: [],
  };
}

/** Load all in-stock candidate products with real pricing and category hierarchy for one store. */
export function loadStoreCandidates(storeId: number): CandidateProduct[] {
  const db = getDb();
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

  const out: CandidateProduct[] = [];
  for (const r of rows) {
    if (r.stock <= 0 || r.price <= 0) continue;
    const sub = catById.get(r.categoryId);
    const top = sub?.parentId ? catById.get(sub.parentId) : sub;
    out.push({
      productId: r.productId,
      variantId: r.variantId,
      name: r.name,
      brand: r.brand,
      unit: r.unit,
      emoji: r.emoji,
      tags: r.tags,
      categoryId: r.categoryId,
      categoryName: sub?.name ?? "Groceries",
      topCategoryId: top?.id ?? r.categoryId,
      topCategoryName: top?.name ?? sub?.name ?? "Groceries",
      price: Number(r.price),
      mrp: Number(r.mrp),
      stock: r.stock,
      maxPerOrder: r.maxPerOrder,
    });
  }
  return out;
}

/** Build the combined signals object from actual database state for a user (or empty fallback). */
export function buildUserSignals(
  userId: string | null,
  opts: {
    profileOverride?: UserProfileBundle;
    maxPrice?: number;
    excludeProductIds?: Set<number>;
  } = {},
): RecommendationSignals {
  const profile = opts.profileOverride ?? (userId ? getUserProfileBundle(userId) : null);
  const budgetSummary = userId ? getBudgetSummary(userId) : null;
  const purchases = userId ? getUserPurchaseSignals(userId) : emptyPurchaseSignals();

  const period = budgetSummary?.period ?? "monthly";
  const budgetAmount = budgetSummary?.budgetAmount ?? 0;
  const remaining = budgetSummary?.remaining ?? 0;
  const configured = Boolean(budgetSummary?.configured);

  const derived = deriveItemPriceTarget({
    configured,
    period,
    budgetAmount,
    remaining,
    maxPriceOverride: opts.maxPrice,
  });

  return {
    goals: profile?.goals ?? [],
    diet: profile?.preferences.diet ?? "none",
    allergies: profile?.preferences.allergies ?? [],
    preferredCategories: profile?.preferences.preferredCategories ?? [],
    budget: {
      configured,
      period,
      budgetAmount,
      remaining,
      targetPrice: derived.targetPrice,
      hardCeiling: derived.hardCeiling,
      isTight: derived.isTight,
      isExhausted: derived.isExhausted,
    },
    purchases,
    maxPrice: opts.maxPrice,
    excludeProductIds: opts.excludeProductIds,
    feedbackByProduct: userId ? getActiveFeedbackMap(userId) : undefined,
  };
}

/**
 * Single flat personalized recommendation list ranked across all active signals.
 * Always grounded in live store inventory and valid pricing.
 */
export function getPersonalizedRecommendations(
  storeId: number,
  userId: string | null,
  opts: {
    limit?: number;
    maxPrice?: number;
    maxPerTopCategory?: number;
    profileOverride?: UserProfileBundle;
    excludeProductIds?: Set<number>;
  } = {},
): ScoredRecommendation[] {
  const candidates = loadStoreCandidates(storeId);
  const signals = buildUserSignals(userId, {
    profileOverride: opts.profileOverride,
    maxPrice: opts.maxPrice,
    excludeProductIds: opts.excludeProductIds,
  });
  return scoreAndRankProducts(candidates, signals, {
    limit: opts.limit ?? RECOMMENDATION_LIMITS.defaultLimit,
    maxPerTopCategory: opts.maxPerTopCategory,
  });
}

/**
 * Build deduplicated, evidence-backed homepage recommendation sections.
 * Only emits sections when sufficient relevant, in-stock products exist.
 */
export function buildRecommendationSections(
  storeId: number,
  userId: string | null,
  opts: { maxPrice?: number } = {},
): RecommendationsPayload {
  const candidates = loadStoreCandidates(storeId);
  const signals = buildUserSignals(userId, { maxPrice: opts.maxPrice });

  const hasGoals = signals.goals.length > 0;
  const hasPreferredCategories = signals.preferredCategories.length > 0;
  const hasBudget = signals.budget.configured;
  const hasPurchaseHistory = signals.purchases.totalValidPurchases > 0;
  const personalized = hasGoals || hasPreferredCategories || hasBudget || hasPurchaseHistory;

  const usedProductIds = new Set<number>();
  const sections: RecommendationSection[] = [];

  // 1. Recommended for You (or sensible discovery fallback when no personalization exists)
  const mainItems = scoreAndRankProducts(candidates, signals, {
    limit: RECOMMENDATION_LIMITS.recommendedForYou,
    maxPerTopCategory: RECOMMENDATION_LIMITS.maxPerTopCategory,
  });
  if (mainItems.length >= RECOMMENDATION_LIMITS.minSectionItems) {
    for (const item of mainItems) usedProductIds.add(item.card.productId);
    sections.push({
      id: "recommended_for_you",
      title: personalized ? "Recommended for you" : "Popular picks near you",
      subtitle: personalized
        ? buildMainSubtitle({ hasGoals, hasPreferredCategories, hasBudget, hasPurchaseHistory })
        : "In-stock essentials at your selected store. Set goals to personalize.",
      seeAllHref: personalized ? "/onboarding" : "/s?q=milk",
      personalized,
      items: mainItems,
    });
  }

  // 2. You May Want Again (strictly from valid non-cancelled purchase history)
  if (hasPurchaseHistory) {
    const repeatCandidates = candidates.filter((c) => signals.purchases.productCounts.has(c.productId));
    const repeatItems = scoreAndRankProducts(
      repeatCandidates,
      {
        ...signals,
        // Allow repeat products even if shown in main rail ONLY if not enough distinct repeats exist,
        // preferring non-duplicates first.
        excludeProductIds: usedProductIds,
      },
      {
        limit: RECOMMENDATION_LIMITS.youMayWantAgain,
        maxPerTopCategory: 4,
      },
    );

    const finalRepeats =
      repeatItems.length >= 1
        ? repeatItems
        : scoreAndRankProducts(repeatCandidates, signals, {
            limit: RECOMMENDATION_LIMITS.youMayWantAgain,
            maxPerTopCategory: 4,
          });

    if (finalRepeats.length >= 1) {
      for (const item of finalRepeats) usedProductIds.add(item.card.productId);
      sections.push({
        id: "you_may_want_again",
        title: "You may want again",
        subtitle: "In-stock items from your previous completed orders.",
        seeAllHref: "/orders",
        personalized: true,
        items: finalRepeats.map((item) => ({
          ...item,
          badge: "Buy again",
          explanation:
            item.purchaseCount > 1
              ? `Purchased ${item.purchaseCount} times in your past orders.`
              : "From your previous order history.",
        })),
      });
    }
  }

  // 3. Based on Your Goals (distinct goal-matched items)
  if (hasGoals) {
    const goalOnlySignals: RecommendationSignals = {
      ...signals,
      preferredCategories: [],
      purchases: emptyPurchaseSignals(),
      excludeProductIds: usedProductIds,
    };
    const goalItems = scoreAndRankProducts(candidates, goalOnlySignals, {
      limit: RECOMMENDATION_LIMITS.basedOnGoals,
      maxPerTopCategory: 2,
    }).filter((item) => item.breakdown.goal > 0);

    if (goalItems.length >= RECOMMENDATION_LIMITS.minSectionItems) {
      for (const item of goalItems) usedProductIds.add(item.card.productId);
      sections.push({
        id: "based_on_goals",
        title: "Based on your goals",
        subtitle: "Matched to the goals you picked during onboarding.",
        seeAllHref: "/onboarding",
        personalized: true,
        items: goalItems,
      });
    }
  }

  // 4. Within Your Budget (strictly within hard ceiling, honest copy if budget exhausted)
  const budgetItems = scoreAndRankProducts(
    candidates,
    { ...signals, excludeProductIds: usedProductIds },
    {
      limit: RECOMMENDATION_LIMITS.withinBudget,
      maxPerTopCategory: 2,
      enforceHardBudget: true,
    },
  );
  if (budgetItems.length >= RECOMMENDATION_LIMITS.minSectionItems) {
    const ceiling = Math.round(signals.budget.hardCeiling);
    const subtitle = signals.budget.isExhausted
      ? `Your ${signals.budget.period} budget is exceeded. Showing lower-priced essentials (₹${ceiling} or less).`
      : hasBudget
        ? `Picks under ₹${ceiling} aligned with your ${signals.budget.period} budget.`
        : `Everyday essentials currently under ₹${ceiling} in stock near you.`;
    sections.push({
      id: "within_budget",
      title: hasBudget ? "Within your budget" : "Good choices. Better prices.",
      subtitle,
      seeAllHref: hasBudget ? "/budget" : "/s?q=dal",
      personalized: hasBudget,
      items: budgetItems,
    });
  }

  return {
    storeId,
    personalized,
    hasGoals,
    hasPreferredCategories,
    hasBudget,
    hasPurchaseHistory,
    budgetContext: {
      configured: signals.budget.configured,
      period: signals.budget.configured ? signals.budget.period : null,
      remaining: signals.budget.configured ? Math.round(signals.budget.remaining) : null,
      itemPriceTarget: Math.round(signals.budget.targetPrice),
      hardCeiling: Math.round(signals.budget.hardCeiling),
      isExhausted: signals.budget.isExhausted,
    },
    sections,
  };
}

function buildMainSubtitle(flags: {
  hasGoals: boolean;
  hasPreferredCategories: boolean;
  hasBudget: boolean;
  hasPurchaseHistory: boolean;
}): string {
  const parts: string[] = [];
  if (flags.hasGoals) parts.push("goals");
  if (flags.hasPreferredCategories) parts.push("preferred categories");
  if (flags.hasBudget) parts.push("budget");
  if (flags.hasPurchaseHistory) parts.push("past orders");
  if (parts.length === 0) return "Matched to your preferences and live store inventory.";
  if (parts.length === 1) return `Ranked using your ${parts[0]} and live store stock.`;
  const last = parts.pop()!;
  return `Ranked using your ${parts.join(", ")} & ${last}.`;
}
