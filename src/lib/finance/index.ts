import "server-only";
import { and, desc, eq, gte, lt, ne } from "drizzle-orm";
import { getDb, schema } from "../db";
import type { Bill } from "../types";
import { computePeriodBounds, FINANCE_THRESHOLDS, localDateKey, type BudgetPeriod, type PeriodBounds } from "./config";
import { resolveTimeZone } from "../timezone";
import {
  buildWarnings,
  computeProjection,
  type BudgetWarning,
  type CategorySpendInsight,
  type SavingsSuggestion,
  type SpendingProjection,
} from "./insights";
import { formatPaise, fromPaise, lineTotalPaise, percentOfPaise, toPaise, type Paise } from "./money";

export type { BudgetPeriod, PeriodBounds, BudgetWarning, CategorySpendInsight, SavingsSuggestion, SpendingProjection };

export interface DailySpendPoint {
  /** YYYY-MM-DD in local time. */
  dateKey: string;
  /** Short display label (e.g. "Mon" or "12 Dec"). */
  label: string;
  amount: number;
  amountPaise: Paise;
  orderCount: number;
}

export interface PeriodComparison {
  available: boolean;
  previousEquivalentLabel: string;
  previousCommitted: number;
  previousCommittedPaise: Paise;
  previousOrderCount: number;
  deltaAmount: number | null;
  deltaPct: number | null;
  note: string;
}

export interface RecentPurchaseView {
  id: number;
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
  purchasedAt: string;
  category: string;
}

export interface FinancialInsights {
  configured: boolean;
  period: BudgetPeriod;
  periodBounds: {
    start: string;
    end: string;
    label: string;
    daysTotal: number;
    daysElapsed: number;
    daysRemaining: number;
    isPartialPeriod: boolean;
    previousEquivalentLabel: string;
  };
  /** Budget limits in rupees. */
  budgetAmount: number;
  budgetAmountPaise: Paise;
  savingsTarget: number;
  categoryBudgets: Record<string, number>;
  /** Authoritative order-level totals (integer paise source of truth). */
  committedSpending: number;
  committedSpendingPaise: Paise;
  completedSpending: number;
  completedSpendingPaise: Paise;
  inProgressSpending: number;
  inProgressSpendingPaise: Paise;
  /** Cancelled orders explicitly excluded from committed/completed spending. */
  cancelledExcluded: { count: number; amount: number; amountPaise: Paise };
  /** Unchecked-out client cart is intentionally excluded from server totals. */
  uncheckedCartIncluded: false;
  remaining: number;
  remainingPaise: Paise;
  percentUsed: number;
  isExhausted: boolean;
  orderCount: number;
  completedOrderCount: number;
  /** Category-wise item spending (purchase_history joined to non-cancelled orders). */
  categorySpend: CategorySpendInsight[];
  highestCategory: { category: string; amount: number; sharePct: number } | null;
  /** Daily committed spending trend series for the active period. */
  dailyTrend: DailySpendPoint[];
  /** Honest equivalent previous-period comparison. */
  comparison: PeriodComparison;
  /** Clearly labeled spending projection estimate. */
  projection: SpendingProjection;
  /** Deduplicated structured warnings with severity levels. */
  warnings: BudgetWarning[];
  /** Actionable, catalog-grounded savings suggestions (zero fabricated alternatives). */
  savingsSuggestions: SavingsSuggestion[];
  /** Flat summary strings (backward compatible with existing UI consumers). */
  insights: string[];
  recentPurchases: RecentPurchaseView[];
}

function parseOrderTotalPaise(billJson: string): Paise {
  try {
    const b = JSON.parse(billJson) as Partial<Bill>;
    return toPaise(Number(b.grandTotal) || 0);
  } catch {
    return 0;
  }
}

function safeCategoryBudgets(raw: string | null | undefined): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (k.trim() && typeof v === "number" && Number.isFinite(v) && v >= 0) {
        out[k.trim()] = Math.round(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Deterministic SQLite-backed financial analytics engine.
 *
 * Guarantees:
 * - All currency sums use integer paise (`₹1 = 100 paise`).
 * - Order `bill.grandTotal` is authoritative for overall committed/completed spending.
 * - Cancelled orders are strictly excluded from committed, completed, category, and trend totals.
 * - `purchase_history` rows are joined to `orders` and never double-counted with `grandTotal`.
 * - Previous-period comparison compares equivalent elapsed durations honestly.
 */
export function getFinancialInsights(
  userId: string,
  opts: { periodOverride?: BudgetPeriod; storeId?: number | null; now?: Date } = {},
): FinancialInsights {
  const db = getDb();
  const row = db.select().from(schema.budgets).where(eq(schema.budgets.userId, userId)).get();
  const period: BudgetPeriod = opts.periodOverride ?? (row?.period === "weekly" ? "weekly" : "monthly");
  const budgetAmount = row ? Number(row.amount) : 2500;
  const budgetPaise = toPaise(budgetAmount);
  const savingsTarget = row ? Number(row.savingsTarget) : 0;
  const savingsTargetPaise = toPaise(savingsTarget);
  const categoryBudgets = safeCategoryBudgets(row?.categoryBudgets);

  const prefRow = db
    .select({ timezone: schema.userPreferences.timezone })
    .from(schema.userPreferences)
    .where(eq(schema.userPreferences.userId, userId))
    .get();
  const timeZone = resolveTimeZone(prefRow?.timezone);

  const bounds = computePeriodBounds(period, opts.now ?? new Date(), timeZone);
  const startIso = bounds.start.toISOString();
  const endIso = bounds.end.toISOString();
  const prevStartIso = bounds.prevStart.toISOString();
  const prevEqEndIso = bounds.prevEquivalentEnd.toISOString();

  // 1. Authoritative order-level records for current period (all statuses so we can report excluded cancelled count)
  const currentOrders = db
    .select({
      id: schema.orders.id,
      bill: schema.orders.bill,
      status: schema.orders.status,
      placedAt: schema.orders.placedAt,
    })
    .from(schema.orders)
    .where(and(eq(schema.orders.userId, userId), gte(schema.orders.placedAt, startIso), lt(schema.orders.placedAt, endIso)))
    .all();

  let committedPaise = 0;
  let completedPaise = 0;
  let inProgressPaise = 0;
  let cancelledPaise = 0;
  let cancelledCount = 0;
  let activeOrderCount = 0;
  let completedOrderCount = 0;

  const dailyBuckets = new Map<string, { paise: Paise; count: number }>();

  for (const o of currentOrders) {
    const totalPaise = parseOrderTotalPaise(o.bill);
    if (o.status === "cancelled") {
      cancelledCount++;
      cancelledPaise += totalPaise;
      continue;
    }
    activeOrderCount++;
    committedPaise += totalPaise;
    if (o.status === "delivered") {
      completedOrderCount++;
      completedPaise += totalPaise;
    } else {
      inProgressPaise += totalPaise;
    }

    const d = new Date(o.placedAt);
    const key = localDateKey(d, timeZone);
    const prevBucket = dailyBuckets.get(key) ?? { paise: 0, count: 0 };
    dailyBuckets.set(key, { paise: prevBucket.paise + totalPaise, count: prevBucket.count + 1 });
  }

  const remainingPaise = budgetPaise - committedPaise;
  const percentUsed = budgetPaise > 0 ? percentOfPaise(committedPaise, budgetPaise) : 0;

  // Build continuous daily trend series up to today (elapsed days)
  const dailyTrend: DailySpendPoint[] = [];
  for (let i = 0; i < bounds.daysElapsed; i++) {
    const day = new Date(bounds.start.getTime() + i * 86_400_000 + 43_200_000); // midday avoids DST jump skipping a day
    const key = localDateKey(day, timeZone);
    const bucket = dailyBuckets.get(key) ?? { paise: 0, count: 0 };
    dailyTrend.push({
      dateKey: key,
      label:
        period === "weekly"
          ? day.toLocaleDateString("en-IN", { weekday: "short", timeZone })
          : day.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone }),
      amount: fromPaise(bucket.paise),
      amountPaise: bucket.paise,
      orderCount: bucket.count,
    });
  }

  // 2. Equivalent previous-period orders (non-cancelled only)
  const prevOrders = db
    .select({ id: schema.orders.id, bill: schema.orders.bill })
    .from(schema.orders)
    .where(
      and(
        eq(schema.orders.userId, userId),
        ne(schema.orders.status, "cancelled"),
        gte(schema.orders.placedAt, prevStartIso),
        lt(schema.orders.placedAt, prevEqEndIso),
      ),
    )
    .all();

  const prevCommittedPaise = prevOrders.reduce((sum, o) => sum + parseOrderTotalPaise(o.bill), 0);
  const hasPrevData = prevOrders.length > 0;
  const deltaPaise = hasPrevData ? committedPaise - prevCommittedPaise : null;
  const deltaPct =
    hasPrevData && prevCommittedPaise > 0
      ? Math.round(((committedPaise - prevCommittedPaise) / prevCommittedPaise) * 100)
      : null;

  const comparison: PeriodComparison = {
    available: hasPrevData,
    previousEquivalentLabel: bounds.previousEquivalentLabel,
    previousCommitted: fromPaise(prevCommittedPaise),
    previousCommittedPaise: prevCommittedPaise,
    previousOrderCount: prevOrders.length,
    deltaAmount: deltaPaise != null ? fromPaise(deltaPaise) : null,
    deltaPct,
    note: hasPrevData
      ? `Compared against ${bounds.previousEquivalentLabel} (equivalent ${bounds.daysElapsed}-day window).`
      : `No non-cancelled orders found in ${bounds.previousEquivalentLabel} for comparison.`,
  };

  // 3. Category breakdown strictly from non-cancelled purchase_history (deduplicated by row id)
  const cats = db.select().from(schema.categories).all();
  const catById = new Map(cats.map((c) => [c.id, c]));

  const currentHist = db
    .select({
      id: schema.purchaseHistory.id,
      orderId: schema.purchaseHistory.orderId,
      productId: schema.purchaseHistory.productId,
      variantId: schema.purchaseHistory.variantId,
      categoryId: schema.purchaseHistory.categoryId,
      name: schema.purchaseHistory.name,
      qty: schema.purchaseHistory.qty,
      unitPrice: schema.purchaseHistory.unitPrice,
      purchasedAt: schema.purchaseHistory.purchasedAt,
    })
    .from(schema.purchaseHistory)
    .innerJoin(schema.orders, eq(schema.purchaseHistory.orderId, schema.orders.id))
    .where(
      and(
        eq(schema.purchaseHistory.userId, userId),
        ne(schema.orders.status, "cancelled"),
        gte(schema.purchaseHistory.purchasedAt, startIso),
        lt(schema.purchaseHistory.purchasedAt, endIso),
      ),
    )
    .orderBy(desc(schema.purchaseHistory.purchasedAt))
    .all();

  const prevHist = db
    .select({
      id: schema.purchaseHistory.id,
      categoryId: schema.purchaseHistory.categoryId,
      qty: schema.purchaseHistory.qty,
      unitPrice: schema.purchaseHistory.unitPrice,
    })
    .from(schema.purchaseHistory)
    .innerJoin(schema.orders, eq(schema.purchaseHistory.orderId, schema.orders.id))
    .where(
      and(
        eq(schema.purchaseHistory.userId, userId),
        ne(schema.orders.status, "cancelled"),
        gte(schema.purchaseHistory.purchasedAt, prevStartIso),
        lt(schema.purchaseHistory.purchasedAt, prevEqEndIso),
      ),
    )
    .all();

  const resolveTopCatName = (catId: number): string => {
    const sub = catById.get(catId);
    const top = sub?.parentId ? catById.get(sub.parentId) : sub;
    return top?.name ?? "Groceries";
  };

  const curCatMap = new Map<string, { paise: Paise; itemCount: number }>();
  const repeatProdMap = new Map<
    number,
    { name: string; count: number; totalPaise: Paise; unitPrice: number; categoryId: number; variantId: number }
  >();
  let totalItemPaise = 0;

  for (const h of currentHist) {
    const linePaise = lineTotalPaise(h.unitPrice, h.qty);
    totalItemPaise += linePaise;
    const label = resolveTopCatName(h.categoryId);
    const prev = curCatMap.get(label) ?? { paise: 0, itemCount: 0 };
    curCatMap.set(label, { paise: prev.paise + linePaise, itemCount: prev.itemCount + h.qty });

    const rp = repeatProdMap.get(h.productId) ?? {
      name: h.name,
      count: 0,
      totalPaise: 0,
      unitPrice: Number(h.unitPrice),
      categoryId: h.categoryId,
      variantId: h.variantId,
    };
    rp.count += 1;
    rp.totalPaise += linePaise;
    repeatProdMap.set(h.productId, rp);
  }

  const prevCatMap = new Map<string, Paise>();
  for (const h of prevHist) {
    const label = resolveTopCatName(h.categoryId);
    prevCatMap.set(label, (prevCatMap.get(label) ?? 0) + lineTotalPaise(h.unitPrice, h.qty));
  }

  const categorySpend: CategorySpendInsight[] = [...curCatMap.entries()]
    .map(([category, data]) => {
      const prevPaise = prevCatMap.get(category) ?? 0;
      const deltaC = hasPrevData ? data.paise - prevPaise : null;
      const deltaP = hasPrevData && prevPaise > 0 ? Math.round(((data.paise - prevPaise) / prevPaise) * 100) : null;
      const isRising =
        hasPrevData &&
        deltaC != null &&
        deltaC >= FINANCE_THRESHOLDS.minRisingDeltaPaise &&
        (deltaP == null || deltaP >= FINANCE_THRESHOLDS.minRisingDeltaPct);

      return {
        category,
        amount: fromPaise(data.paise),
        amountPaise: data.paise,
        sharePct: totalItemPaise > 0 ? percentOfPaise(data.paise, totalItemPaise) : 0,
        itemCount: data.itemCount,
        budget: categoryBudgets[category],
        previousAmount: fromPaise(prevPaise),
        previousAmountPaise: prevPaise,
        deltaAmount: deltaC != null ? fromPaise(deltaC) : null,
        deltaPct: deltaP,
        isRising,
      };
    })
    .sort((a, b) => b.amountPaise - a.amountPaise || a.category.localeCompare(b.category));

  const highestCategory = categorySpend[0]
    ? { category: categorySpend[0].category, amount: categorySpend[0].amount, sharePct: categorySpend[0].sharePct }
    : null;

  // 4. Projection & structured warnings
  const projection = computeProjection({
    committedPaise,
    budgetPaise,
    orderCount: activeOrderCount,
    bounds,
  });

  const warnings = buildWarnings({
    budgetPaise,
    committedPaise,
    orderCount: activeOrderCount,
    savingsTargetPaise,
    bounds,
    categories: categorySpend,
    projection,
    hasPreviousPeriodData: hasPrevData,
  });

  // 5. Actionable savings suggestions grounded in actual purchase data & optional store inventory
  const savingsSuggestions = buildSavingsSuggestions({
    categorySpend,
    repeatProdMap,
    projection,
    storeId: opts.storeId ?? null,
    period,
  });

  // 6. Backward-compatible flat insights array
  const insights = warnings.map((w) => w.message);

  // 7. Recent purchases (strictly non-cancelled, newest first)
  const recentPurchases: RecentPurchaseView[] = currentHist.slice(0, 8).map((h) => ({
    id: h.id,
    name: h.name,
    qty: h.qty,
    unitPrice: Number(h.unitPrice),
    total: fromPaise(lineTotalPaise(h.unitPrice, h.qty)),
    purchasedAt: h.purchasedAt,
    category: resolveTopCatName(h.categoryId),
  }));

  return {
    configured: Boolean(row),
    period,
    periodBounds: {
      start: startIso,
      end: endIso,
      label: bounds.label,
      daysTotal: bounds.daysTotal,
      daysElapsed: bounds.daysElapsed,
      daysRemaining: bounds.daysRemaining,
      isPartialPeriod: bounds.isPartialPeriod,
      previousEquivalentLabel: bounds.previousEquivalentLabel,
    },
    budgetAmount: fromPaise(budgetPaise),
    budgetAmountPaise: budgetPaise,
    savingsTarget: fromPaise(savingsTargetPaise),
    categoryBudgets,
    committedSpending: fromPaise(committedPaise),
    committedSpendingPaise: committedPaise,
    completedSpending: fromPaise(completedPaise),
    completedSpendingPaise: completedPaise,
    inProgressSpending: fromPaise(inProgressPaise),
    inProgressSpendingPaise: inProgressPaise,
    cancelledExcluded: {
      count: cancelledCount,
      amount: fromPaise(cancelledPaise),
      amountPaise: cancelledPaise,
    },
    uncheckedCartIncluded: false,
    remaining: fromPaise(remainingPaise),
    remainingPaise,
    percentUsed,
    isExhausted: budgetPaise > 0 && remainingPaise <= 0,
    orderCount: activeOrderCount,
    completedOrderCount,
    categorySpend,
    highestCategory,
    dailyTrend,
    comparison,
    projection,
    warnings,
    savingsSuggestions,
    insights,
    recentPurchases,
  };
}

function buildSavingsSuggestions(params: {
  categorySpend: CategorySpendInsight[];
  repeatProdMap: Map<
    number,
    { name: string; count: number; totalPaise: Paise; unitPrice: number; categoryId: number; variantId: number }
  >;
  projection: SpendingProjection;
  storeId: number | null;
  period: BudgetPeriod;
}): SavingsSuggestion[] {
  const { categorySpend, repeatProdMap, projection, storeId, period } = params;
  const suggestions: SavingsSuggestion[] = [];

  // High-share category suggestion
  const topCat = categorySpend[0];
  if (topCat && topCat.sharePct >= FINANCE_THRESHOLDS.highCategorySharePct && topCat.amountPaise >= FINANCE_THRESHOLDS.minSpendForShareInsightPaise) {
    suggestions.push({
      id: `focus-${topCat.category.toLowerCase()}`,
      type: "category_focus",
      title: `Review ${topCat.category} spending`,
      message: `${topCat.category} represents ${topCat.sharePct}% (${formatPaise(topCat.amountPaise)}) of your item spend this ${period === "weekly" ? "week" : "month"}. Setting a category cap can keep it predictable.`,
    });
  }

  // Repeated purchase suggestion
  const repeated = [...repeatProdMap.entries()]
    .filter(([, v]) => v.count >= FINANCE_THRESHOLDS.minRepeatPurchaseCount)
    .sort((a, b) => b[1].totalPaise - a[1].totalPaise);

  if (repeated[0]) {
    const [, item] = repeated[0];
    suggestions.push({
      id: `repeat-${repeated[0][0]}`,
      type: "repeat_purchase",
      title: `Frequent buy: ${item.name}`,
      message: `Ordered ${item.count} times this ${period === "weekly" ? "week" : "month"} (${formatPaise(item.totalPaise)} total). Buying a larger pack size can reduce repeat delivery fees.`,
    });
  }

  // Genuine cheaper in-stock alternative from the live store catalog (only when storeId is available)
  if (storeId && repeatProdMap.size > 0) {
    const db = getDb();
    const candidates = [...repeatProdMap.entries()].sort((a, b) => b[1].totalPaise - a[1].totalPaise).slice(0, 4);
    for (const [productId, purchased] of candidates) {
      const alt = db
        .select({
          productId: schema.products.id,
          variantId: schema.variants.id,
          name: schema.products.name,
          brand: schema.products.brand,
          unit: schema.variants.unitLabel,
          price: schema.inventory.price,
          mrp: schema.variants.mrp,
          stock: schema.inventory.stock,
        })
        .from(schema.inventory)
        .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
        .innerJoin(schema.products, eq(schema.variants.productId, schema.products.id))
        .where(
          and(
            eq(schema.inventory.storeId, storeId),
            eq(schema.products.categoryId, purchased.categoryId),
            ne(schema.products.id, productId),
          ),
        )
        .all()
        .filter((r) => r.stock > 0 && r.price > 0 && toPaise(r.price) < toPaise(purchased.unitPrice))
        .sort((a, b) => a.price - b.price)[0];

      if (alt) {
        const unitSavingsPaise = toPaise(purchased.unitPrice) - toPaise(alt.price);
        if (unitSavingsPaise >= 500) {
          suggestions.push({
            id: `alt-${productId}-${alt.variantId}`,
            type: "cheaper_alternative",
            title: `Lower-priced option in stock`,
            message: `${alt.name} (${alt.unit}) is ${formatPaise(toPaise(alt.price))}, which is ${formatPaise(unitSavingsPaise)} less per unit than ${purchased.name} (${formatPaise(toPaise(purchased.unitPrice))}).`,
            alternative: {
              productId: alt.productId,
              variantId: alt.variantId,
              name: alt.name,
              brand: alt.brand,
              unit: alt.unit,
              price: Number(alt.price),
              mrp: Number(alt.mrp),
              replacesName: purchased.name,
              estimatedUnitSavings: fromPaise(unitSavingsPaise),
            },
          });
          break;
        }
      }
    }
  }

  // Remaining daily allowance pace hint
  if (projection.available && projection.likelyToExceed && projection.remainingDailyAllowance != null) {
    suggestions.push({
      id: "budget-pace-tip",
      type: "budget_pace",
      title: "Adjust daily pace",
      message: `Keeping upcoming orders near ${formatPaise(toPaise(projection.remainingDailyAllowance))}/day will help stay within your ${period} limit.`,
    });
  }

  return suggestions;
}
