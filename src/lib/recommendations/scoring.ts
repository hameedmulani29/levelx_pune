import { GOAL_BY_ID, matchesDiet } from "../goals-config";
import type { ProductCard } from "../types";
import { FEEDBACK_ADJUSTMENTS, normalizePreferredCategories, RECOMMENDATION_LIMITS, RECOMMENDATION_WEIGHTS } from "./config";
import type { ActiveFeedbackEntry } from "./feedback";

export interface CandidateProduct {
  productId: number;
  variantId: number;
  name: string;
  brand: string;
  unit: string;
  emoji: string;
  tags: string;
  categoryId: number;
  categoryName: string;
  topCategoryId: number;
  topCategoryName: string;
  price: number;
  mrp: number;
  stock: number;
  maxPerOrder: number;
}

export interface PurchaseSignalSummary {
  /** Number of valid (non-cancelled) purchases per productId. */
  productCounts: Map<number, number>;
  /** Most recent non-cancelled purchase ISO timestamp per productId. */
  productLastPurchasedAt: Map<number, string>;
  /** Number of valid (non-cancelled) purchases per top-level category name (lowercase). */
  topCategoryCounts: Map<string, number>;
  /** Total valid purchase line entries across non-cancelled orders. */
  totalValidPurchases: number;
  /** Ordered distinct product IDs from most recent valid purchases. */
  recentProductIds: number[];
}

export interface RecommendationSignals {
  goals: { goalId: string; customLabel: string | null }[];
  diet: "none" | "veg" | "vegan" | "non_veg";
  allergies: string[];
  preferredCategories: string[];
  budget: {
    configured: boolean;
    period: "weekly" | "monthly";
    budgetAmount: number;
    remaining: number;
    targetPrice: number;
    hardCeiling: number;
    isTight: boolean;
    isExhausted: boolean;
  };
  purchases: PurchaseSignalSummary;
  /** Optional explicit maxPrice filter from API query. */
  maxPrice?: number;
  /** Optional product IDs explicitly excluded by caller. */
  excludeProductIds?: Set<number>;
  /** Optional user-scoped active feedback entries (Phase C3.4 adjustment layer). */
  feedbackByProduct?: Map<number, ActiveFeedbackEntry>;
}

export type ExplanationReasonCode =
  | "goal_match"
  | "preferred_category"
  | "budget_fit"
  | "repeat_purchase"
  | "familiar_category"
  | "discount"
  | "available_fallback";

export interface SignalBreakdown {
  goal: number;
  category: number;
  budget: number;
  purchaseHistory: number;
  discount: number;
}

export interface ScoredRecommendation {
  card: ProductCard;
  topCategoryName: string;
  categoryName: string;
  /** Normalized internal ranking score in [0, 1]. NOT a probability. */
  score: number;
  breakdown: SignalBreakdown;
  /** Short badge label suitable for a compact product card. */
  badge: string;
  /** Human-readable explanation strictly grounded in matched signals. */
  explanation: string;
  /** Ordered reason codes explaining which signals contributed. */
  reasons: ExplanationReasonCode[];
  /** Primary matched goal label, if any. */
  matchedGoalLabel: string | null;
  /** Purchase count from valid (non-cancelled) orders. */
  purchaseCount: number;
}

export function isEligibleProduct(c: CandidateProduct): boolean {
  if (!Number.isFinite(c.stock) || c.stock <= 0) return false;
  if (!Number.isFinite(c.price) || c.price <= 0) return false;
  if (!Number.isFinite(c.mrp) || c.mrp < 0) return false;
  if (!c.name || !c.name.trim()) return false;
  if (!Number.isInteger(c.productId) || !Number.isInteger(c.variantId)) return false;
  return true;
}

/**
 * Deterministic scoring, normalization, explanation generation, and category-diverse ranking.
 * Guarantees identical outputs for identical inputs (stable tie-breaking by productId/variantId).
 */
export function scoreAndRankProducts(
  candidates: CandidateProduct[],
  signals: RecommendationSignals,
  opts: {
    limit?: number;
    maxPerTopCategory?: number;
    enforceHardBudget?: boolean;
  } = {},
): ScoredRecommendation[] {
  const limit = opts.limit ?? RECOMMENDATION_LIMITS.defaultLimit;
  const maxPerTopCategory = opts.maxPerTopCategory ?? RECOMMENDATION_LIMITS.maxPerTopCategory;

  // Precompute goal keywords & suggested categories
  const keywordToGoal = new Map<string, string>();
  const suggestedTopCats = new Map<string, string>(); // lower top cat name -> goal label
  for (const g of signals.goals) {
    const def = GOAL_BY_ID.get(g.goalId);
    if (!def) continue;
    const label = g.goalId === "custom" && g.customLabel?.trim() ? g.customLabel.trim() : def.label;
    for (const kw of def.keywords) {
      if (!keywordToGoal.has(kw.toLowerCase())) {
        keywordToGoal.set(kw.toLowerCase(), label);
      }
    }
    for (const cat of normalizePreferredCategories(def.suggestedCategories)) {
      if (!suggestedTopCats.has(cat)) {
        suggestedTopCats.set(cat, label);
      }
    }
  }

  const preferredCats = normalizePreferredCategories(signals.preferredCategories);
  const maxProductCount = Math.max(0, ...signals.purchases.productCounts.values());
  const maxCatCount = Math.max(0, ...signals.purchases.topCategoryCounts.values());
  const hasGoalSignals = keywordToGoal.size > 0 || suggestedTopCats.size > 0;
  const hasPrefCatSignals = preferredCats.size > 0;
  const hasPurchaseSignals = signals.purchases.totalValidPurchases > 0;
  const hasBudgetSignals = signals.budget.configured || signals.maxPrice != null;

  // Active weights are re-normalized so scores always stay in [0, 1].
  const activeWeightSum =
    (hasGoalSignals ? RECOMMENDATION_WEIGHTS.goal : 0) +
    (hasPrefCatSignals ? RECOMMENDATION_WEIGHTS.category : 0) +
    (hasBudgetSignals ? RECOMMENDATION_WEIGHTS.budget : 0) +
    (hasPurchaseSignals ? RECOMMENDATION_WEIGHTS.purchaseHistory : 0) +
    RECOMMENDATION_WEIGHTS.discount;

  const bestByProduct = new Map<number, ScoredRecommendation>();

  const hardExcludeSet = new Set<string>(FEEDBACK_ADJUSTMENTS.hardExcludeTypes);
  const wrongSubCategories = new Set<number>();
  if (signals.feedbackByProduct) {
    for (const fb of signals.feedbackByProduct.values()) {
      if (fb.feedbackType === "wrong_category" && fb.categoryId != null) {
        wrongSubCategories.add(fb.categoryId);
      }
    }
  }

  for (const c of candidates) {
    if (!isEligibleProduct(c)) continue;
    if (signals.excludeProductIds?.has(c.productId)) continue;
    const activeFb = signals.feedbackByProduct?.get(c.productId);
    if (activeFb && hardExcludeSet.has(activeFb.feedbackType)) continue;
    if (signals.maxPrice != null && c.price > signals.maxPrice) continue;
    if (opts.enforceHardBudget && c.price > signals.budget.hardCeiling) continue;
    if (!matchesDiet({ name: c.name, brand: c.brand, tags: c.tags }, signals.diet, signals.allergies)) continue;

    const text = `${c.name} ${c.brand} ${c.tags} ${c.categoryName}`.toLowerCase();
    const topLower = c.topCategoryName.toLowerCase();
    const subLower = c.categoryName.toLowerCase();

    // 1. Goal relevance [0, 1]
    let goalScore = 0;
    let matchedGoalLabel: string | null = null;
    if (hasGoalSignals) {
      let kwHits = 0;
      for (const [kw, label] of keywordToGoal.entries()) {
        if (text.includes(kw)) {
          kwHits++;
          if (!matchedGoalLabel) matchedGoalLabel = label;
        }
      }
      const catGoalLabel = suggestedTopCats.get(topLower) ?? suggestedTopCats.get(subLower) ?? null;
      if (kwHits > 0) {
        goalScore = Math.min(1, 0.55 + Math.min(3, kwHits) * 0.15);
      } else if (catGoalLabel) {
        goalScore = 0.4;
        if (!matchedGoalLabel) matchedGoalLabel = catGoalLabel;
      }
    }

    // 2. Preferred category match [0, 1]
    let categoryScore = 0;
    const isPreferredCategory = hasPrefCatSignals && (preferredCats.has(topLower) || preferredCats.has(subLower));
    if (isPreferredCategory) {
      categoryScore = 1;
    }

    // 3. Budget compatibility [0, 1]
    let budgetScore = 0;
    const target = signals.budget.targetPrice;
    if (hasBudgetSignals) {
      if (c.price <= target) {
        // Items comfortably within target score highest; slightly favoring lower prices when tight.
        const closeness = signals.budget.isTight ? 1 - Math.min(1, c.price / Math.max(1, target)) * 0.25 : 1;
        budgetScore = Math.max(0.7, Math.min(1, closeness));
      } else if (c.price <= signals.budget.hardCeiling) {
        const span = Math.max(1, signals.budget.hardCeiling - target);
        budgetScore = Math.max(0.35, 0.7 - ((c.price - target) / span) * 0.35);
      } else {
        // Over target ceiling: penalize smoothly without falsely hiding everything unless enforced.
        const ratio = c.price / Math.max(1, signals.budget.hardCeiling);
        budgetScore = Math.max(0, 0.25 - (ratio - 1) * 0.2);
      }
    }

    // 4. Purchase history [0, 1]
    let purchaseHistoryScore = 0;
    const purchaseCount = signals.purchases.productCounts.get(c.productId) ?? 0;
    const catPurchaseCount = signals.purchases.topCategoryCounts.get(topLower) ?? 0;
    if (hasPurchaseSignals) {
      if (purchaseCount > 0 && maxProductCount > 0) {
        purchaseHistoryScore = 0.65 + 0.35 * (purchaseCount / maxProductCount);
      } else if (catPurchaseCount > 0 && maxCatCount > 0) {
        purchaseHistoryScore = 0.35 * (catPurchaseCount / maxCatCount);
      }
    }

    // 5. Discount value signal [0, 1]
    const discountPct = c.mrp > c.price && c.mrp > 0 ? Math.round(((c.mrp - c.price) / c.mrp) * 100) : 0;
    const discountScore = discountPct > 0 ? Math.min(1, discountPct / 25) : 0;

    // Weighted sum normalized to [0, 1]
    const weightedSum =
      (hasGoalSignals ? goalScore * RECOMMENDATION_WEIGHTS.goal : 0) +
      (hasPrefCatSignals ? categoryScore * RECOMMENDATION_WEIGHTS.category : 0) +
      (hasBudgetSignals ? budgetScore * RECOMMENDATION_WEIGHTS.budget : 0) +
      (hasPurchaseSignals ? purchaseHistoryScore * RECOMMENDATION_WEIGHTS.purchaseHistory : 0) +
      discountScore * RECOMMENDATION_WEIGHTS.discount;

    const baseScore = activeWeightSum > 0 ? weightedSum / activeWeightSum : 0;
    let feedbackPenalty = 0;
    if (activeFb) {
      if (activeFb.feedbackType === "already_purchased") feedbackPenalty = FEEDBACK_ADJUSTMENTS.penalties.already_purchased;
      else if (activeFb.feedbackType === "prefer_alternative") feedbackPenalty = FEEDBACK_ADJUSTMENTS.penalties.prefer_alternative;
      else if (activeFb.feedbackType === "wrong_category") feedbackPenalty = FEEDBACK_ADJUSTMENTS.penalties.wrong_category;
      else if (activeFb.feedbackType === "too_expensive") feedbackPenalty = FEEDBACK_ADJUSTMENTS.penalties.too_expensive;
    } else if (wrongSubCategories.has(c.categoryId)) {
      feedbackPenalty = FEEDBACK_ADJUSTMENTS.wrongCategorySubPenalty;
    }
    const score = Math.round(Math.max(0, Math.min(1, baseScore - feedbackPenalty)) * 10000) / 10000;

    const reasons: ExplanationReasonCode[] = [];
    if (goalScore > 0 && matchedGoalLabel) reasons.push("goal_match");
    if (isPreferredCategory) reasons.push("preferred_category");
    if (purchaseCount > 0) reasons.push("repeat_purchase");
    else if (purchaseHistoryScore >= 0.2) reasons.push("familiar_category");
    if (hasBudgetSignals && c.price <= signals.budget.hardCeiling && !signals.budget.isExhausted) reasons.push("budget_fit");
    if (discountPct > 0) reasons.push("discount");
    if (reasons.length === 0) reasons.push("available_fallback");

    const { badge, explanation } = buildExplanation({
      matchedGoalLabel,
      goalScore,
      isPreferredCategory,
      topCategoryName: c.topCategoryName,
      purchaseCount,
      catPurchaseCount,
      price: c.price,
      discountPct,
      budget: signals.budget,
      hasBudgetSignals,
    });

    const card: ProductCard = {
      productId: c.productId,
      variantId: c.variantId,
      name: c.name,
      brand: c.brand,
      unit: c.unit,
      emoji: c.emoji,
      price: Number(c.price),
      mrp: Number(c.mrp),
      stock: c.stock,
      maxPerOrder: c.maxPerOrder,
      categoryId: c.categoryId,
    };

    const scored: ScoredRecommendation = {
      card,
      topCategoryName: c.topCategoryName,
      categoryName: c.categoryName,
      score,
      breakdown: {
        goal: round2(goalScore),
        category: round2(categoryScore),
        budget: round2(budgetScore),
        purchaseHistory: round2(purchaseHistoryScore),
        discount: round2(discountScore),
      },
      badge,
      explanation,
      reasons,
      matchedGoalLabel,
      purchaseCount,
    };

    const prev = bestByProduct.get(c.productId);
    if (
      !prev ||
      scored.score > prev.score ||
      (scored.score === prev.score && scored.card.price < prev.card.price) ||
      (scored.score === prev.score && scored.card.price === prev.card.price && scored.card.variantId < prev.card.variantId)
    ) {
      bestByProduct.set(c.productId, scored);
    }
  }

  // Stable deterministic sort
  const ranked = [...bestByProduct.values()].sort(
    (a, b) =>
      b.score - a.score ||
      a.card.price - b.card.price ||
      a.card.productId - b.card.productId ||
      a.card.variantId - b.card.variantId,
  );

  return applyCategoryDiversity(ranked, limit, maxPerTopCategory);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Pass 1 selects highest-scoring items while capping per top-level category.
 * Pass 2 fills any remaining slots with the next-highest-scoring items so relevance
 * and result count aren't unnecessarily sacrificed when the catalog subset is small.
 */
function applyCategoryDiversity(
  ranked: ScoredRecommendation[],
  limit: number,
  maxPerTopCategory: number,
): ScoredRecommendation[] {
  if (limit <= 0 || ranked.length === 0) return [];
  if (maxPerTopCategory <= 0) return ranked.slice(0, limit);

  const selected: ScoredRecommendation[] = [];
  const overflow: ScoredRecommendation[] = [];
  const counts = new Map<string, number>();

  for (const item of ranked) {
    if (selected.length >= limit) break;
    const key = item.topCategoryName.toLowerCase();
    const used = counts.get(key) ?? 0;
    if (used < maxPerTopCategory) {
      counts.set(key, used + 1);
      selected.push(item);
    } else {
      overflow.push(item);
    }
  }

  for (const item of overflow) {
    if (selected.length >= limit) break;
    selected.push(item);
  }

  return selected;
}

function buildExplanation(params: {
  matchedGoalLabel: string | null;
  goalScore: number;
  isPreferredCategory: boolean;
  topCategoryName: string;
  purchaseCount: number;
  catPurchaseCount: number;
  price: number;
  discountPct: number;
  budget: RecommendationSignals["budget"];
  hasBudgetSignals: boolean;
}): { badge: string; explanation: string } {
  const {
    matchedGoalLabel,
    goalScore,
    isPreferredCategory,
    topCategoryName,
    purchaseCount,
    catPurchaseCount,
    price,
    discountPct,
    budget,
    hasBudgetSignals,
  } = params;

  const isAffordable = hasBudgetSignals && price <= budget.hardCeiling && !budget.isExhausted;

  // Priority-ordered, grounded explanations without inventing health or nutritional claims.
  if (matchedGoalLabel && goalScore >= 0.55) {
    if (isPreferredCategory) {
      return {
        badge: matchedGoalLabel,
        explanation: `Matches your "${matchedGoalLabel}" goal and preferred category (${topCategoryName}).`,
      };
    }
    if (purchaseCount > 0) {
      return {
        badge: "Goal + Repeat",
        explanation: `Matches your "${matchedGoalLabel}" goal and you've bought this before.`,
      };
    }
    if (isAffordable) {
      return {
        badge: matchedGoalLabel,
        explanation: `Matches your "${matchedGoalLabel}" goal within your current ₹${Math.round(budget.hardCeiling)} item range.`,
      };
    }
    if (discountPct > 0) {
      return {
        badge: `${matchedGoalLabel} · ${discountPct}% off`,
        explanation: `Matches your "${matchedGoalLabel}" goal, currently ${discountPct}% below MRP.`,
      };
    }
    return {
      badge: matchedGoalLabel,
      explanation: `Recommended because you selected "${matchedGoalLabel}" as a goal.`,
    };
  }

  if (isPreferredCategory) {
    if (isAffordable) {
      return {
        badge: "Preferred category",
        explanation: `From your preferred ${topCategoryName} category and within your budget range.`,
      };
    }
    if (purchaseCount > 0) {
      return {
        badge: "Preferred · Repeat",
        explanation: `From your preferred ${topCategoryName} category and previously purchased.`,
      };
    }
    return {
      badge: "Preferred category",
      explanation: `Matches your preferred shopping category: ${topCategoryName}.`,
    };
  }

  if (purchaseCount > 0) {
    return {
      badge: "Buy again",
      explanation:
        purchaseCount > 1
          ? `You've purchased this ${purchaseCount} times in past orders.`
          : "Based on your previous purchase history.",
    };
  }

  if (matchedGoalLabel && goalScore > 0) {
    return {
      badge: matchedGoalLabel,
      explanation: `From a category aligned with your "${matchedGoalLabel}" goal.`,
    };
  }

  if (catPurchaseCount > 0) {
    return {
      badge: "Similar category",
      explanation: `From ${topCategoryName}, a category you've shopped before.`,
    };
  }

  if (budget.configured && budget.isExhausted) {
    return {
      badge: "Lower-priced pick",
      explanation: `Your ${budget.period} budget is currently exceeded; this is a lower-priced in-stock option (₹${Math.round(price)}).`,
    };
  }

  if (isAffordable) {
    return {
      badge: "Within budget",
      explanation: budget.configured
        ? `Fits within your ${budget.period} budget target at ₹${Math.round(price)}.`
        : `Budget-friendly pick at ₹${Math.round(price)} in stock near you.`,
    };
  }

  if (discountPct > 0) {
    return {
      badge: `${discountPct}% off`,
      explanation: `In stock near you at ${discountPct}% off MRP (₹${Math.round(price)}).`,
    };
  }

  return {
    badge: "In stock",
    explanation: "Currently available at your selected store.",
  };
}
