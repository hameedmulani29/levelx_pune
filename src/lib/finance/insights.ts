import { FINANCE_THRESHOLDS, type PeriodBounds } from "./config";
import { formatPaise, fromPaise, percentOfPaise, type Paise } from "./money";

export type WarningLevel = "info" | "caution" | "high" | "exceeded";

export interface BudgetWarning {
  id: string;
  level: WarningLevel;
  title: string;
  message: string;
}

export interface CategorySpendInsight {
  category: string;
  /** Committed item-level spend in rupees (from non-cancelled purchase_history). */
  amount: number;
  amountPaise: Paise;
  /** Percentage of total category item spending (0–100). */
  sharePct: number;
  /** Number of non-cancelled order line entries in this category. */
  itemCount: number;
  /** Optional user-configured budget cap for this category (rupees). */
  budget?: number;
  /** Previous equivalent period spend (rupees) if historical orders exist. */
  previousAmount: number;
  previousAmountPaise: Paise;
  /** Delta vs. previous equivalent period (current - previous) in rupees. */
  deltaAmount: number | null;
  deltaPct: number | null;
  isRising: boolean;
}

export interface SpendingProjection {
  available: boolean;
  /** Estimated total committed spend at end of period (rupees). NOT confirmed spend. */
  projectedTotal: number | null;
  projectedTotalPaise: Paise | null;
  /** Daily committed spend average used for projection (rupees/day). */
  dailyAverage: number;
  dailyAveragePaise: Paise;
  /** Remaining safe daily allowance to stay within budget (rupees/day). */
  remainingDailyAllowance: number | null;
  likelyToExceed: boolean;
  /** Clear explanation of assumptions and partial-period caveats. */
  assumption: string;
}

export interface SavingsSuggestion {
  id: string;
  type: "category_focus" | "repeat_purchase" | "cheaper_alternative" | "budget_pace";
  title: string;
  message: string;
  /** Optional concrete catalog alternative grounded in live SQLite inventory & pricing. */
  alternative?: {
    productId: number;
    variantId: number;
    name: string;
    brand: string;
    unit: string;
    price: number;
    mrp: number;
    replacesName: string;
    estimatedUnitSavings: number;
  };
}

/**
 * Compute an honest, clearly labeled spending projection based strictly on
 * elapsed days and committed orders in the active period.
 */
export function computeProjection(params: {
  committedPaise: Paise;
  budgetPaise: Paise;
  orderCount: number;
  bounds: PeriodBounds;
}): SpendingProjection {
  const { committedPaise, budgetPaise, orderCount, bounds } = params;
  const dailyAveragePaise = bounds.daysElapsed > 0 ? Math.round(committedPaise / bounds.daysElapsed) : 0;
  const remainingPaise = budgetPaise - committedPaise;
  const remainingDailyAllowance =
    budgetPaise > 0 && bounds.daysRemaining > 0
      ? fromPaise(Math.max(0, Math.round(remainingPaise / bounds.daysRemaining)))
      : budgetPaise > 0
        ? fromPaise(Math.max(0, remainingPaise))
        : null;

  if (
    bounds.daysElapsed < FINANCE_THRESHOLDS.minDaysElapsedForProjection ||
    orderCount < FINANCE_THRESHOLDS.minOrdersForProjection ||
    committedPaise <= 0
  ) {
    return {
      available: false,
      projectedTotal: null,
      projectedTotalPaise: null,
      dailyAverage: fromPaise(dailyAveragePaise),
      dailyAveragePaise,
      remainingDailyAllowance,
      likelyToExceed: budgetPaise > 0 && committedPaise > budgetPaise,
      assumption: `Need at least ${FINANCE_THRESHOLDS.minDaysElapsedForProjection} elapsed days and ${FINANCE_THRESHOLDS.minOrdersForProjection} committed order in this ${bounds.period === "weekly" ? "week" : "month"} to estimate pace.`,
    };
  }

  const projectedTotalPaise = Math.round(dailyAveragePaise * bounds.daysTotal);
  const likelyToExceed = budgetPaise > 0 && projectedTotalPaise > budgetPaise;

  return {
    available: true,
    projectedTotal: fromPaise(projectedTotalPaise),
    projectedTotalPaise,
    dailyAverage: fromPaise(dailyAveragePaise),
    dailyAveragePaise,
    remainingDailyAllowance,
    likelyToExceed,
    assumption: `Estimate based on ${formatPaise(dailyAveragePaise)}/day across ${bounds.daysElapsed} elapsed day${bounds.daysElapsed === 1 ? "" : "s"} of a ${bounds.daysTotal}-day ${bounds.period === "weekly" ? "week" : "month"}. Actual spending may vary.`,
  };
}

/**
 * Generate deduplicated, severity-ranked deterministic warnings strictly from
 * computed integer-paise financial metrics.
 */
export function buildWarnings(params: {
  budgetPaise: Paise;
  committedPaise: Paise;
  orderCount: number;
  savingsTargetPaise: Paise;
  bounds: PeriodBounds;
  categories: CategorySpendInsight[];
  projection: SpendingProjection;
  hasPreviousPeriodData: boolean;
}): BudgetWarning[] {
  const {
    budgetPaise,
    committedPaise,
    orderCount,
    savingsTargetPaise,
    bounds,
    categories,
    projection,
    hasPreviousPeriodData,
  } = params;

  const warnings: BudgetWarning[] = [];
  const periodWord = bounds.period === "weekly" ? "week" : "month";
  const pct = budgetPaise > 0 ? percentOfPaise(committedPaise, budgetPaise) : 0;
  const remainingPaise = budgetPaise - committedPaise;

  if (budgetPaise <= 0) {
    warnings.push({
      id: "zero-budget",
      level: "info",
      title: "No active budget limit",
      message: "Set a budget greater than ₹0 to track utilization and remaining spending room.",
    });
    return warnings;
  }

  if (orderCount === 0) {
    warnings.push({
      id: "no-orders",
      level: "info",
      title: `Full ${bounds.period} budget available`,
      message: `No non-cancelled orders yet this ${periodWord} (${bounds.label}). You have ${formatPaise(budgetPaise)} remaining.`,
    });
  } else if (remainingPaise < 0) {
    warnings.push({
      id: "budget-exceeded",
      level: "exceeded",
      title: `${bounds.period === "weekly" ? "Weekly" : "Monthly"} budget exceeded`,
      message: `Committed spending is ${formatPaise(Math.abs(remainingPaise))} over your ${formatPaise(budgetPaise)} limit (${pct}% used).`,
    });
  } else if (pct >= FINANCE_THRESHOLDS.highUtilizationPct) {
    warnings.push({
      id: "budget-high",
      level: "high",
      title: `${pct}% of ${bounds.period} budget used`,
      message: `Only ${formatPaise(remainingPaise)} remains for the rest of this ${periodWord} (${bounds.daysRemaining} day${bounds.daysRemaining === 1 ? "" : "s"} left).`,
    });
  } else if (pct >= FINANCE_THRESHOLDS.cautionUtilizationPct) {
    warnings.push({
      id: "budget-caution",
      level: "caution",
      title: `${pct}% of ${bounds.period} budget used`,
      message: `${formatPaise(remainingPaise)} remaining across ${bounds.daysRemaining} day${bounds.daysRemaining === 1 ? "" : "s"} left in ${bounds.label}.`,
    });
  } else {
    warnings.push({
      id: "budget-on-track",
      level: "info",
      title: "Budget on track",
      message: `${formatPaise(remainingPaise)} remaining (${Math.max(0, 100 - pct)}% of your ${bounds.period} limit).`,
    });
  }

  // Projection warning (only if not already exceeded)
  if (remainingPaise >= 0 && projection.available && projection.likelyToExceed && projection.projectedTotalPaise != null) {
    warnings.push({
      id: "pace-projection",
      level: "caution",
      title: "Projected to exceed budget",
      message: `At your current pace (${formatPaise(projection.dailyAveragePaise)}/day), estimated ${bounds.period} spend could reach ${formatPaise(projection.projectedTotalPaise)}.`,
    });
  }

  // Category-specific budget exceeded warnings
  for (const cat of categories) {
    if (cat.budget != null && cat.budget > 0 && cat.amount > cat.budget) {
      warnings.push({
        id: `cat-over-${cat.category.toLowerCase()}`,
        level: "high",
        title: `${cat.category} over category limit`,
        message: `${formatPaise(cat.amountPaise)} committed against your ₹${Math.round(cat.budget).toLocaleString("en-IN")} limit.`,
      });
    }
  }

  // Top category concentration (only when meaningful spending exists)
  const topCat = categories[0];
  if (topCat && committedPaise >= FINANCE_THRESHOLDS.minSpendForShareInsightPaise && topCat.sharePct >= FINANCE_THRESHOLDS.highCategorySharePct) {
    warnings.push({
      id: "top-cat-share",
      level: "info",
      title: `${topCat.category} leads spending`,
      message: `${topCat.category} accounts for ${topCat.sharePct}% of your item spending (${formatPaise(topCat.amountPaise)}).`,
    });
  }

  // Rising category vs. previous equivalent period
  if (hasPreviousPeriodData) {
    const biggestRise = categories
      .filter((c) => c.isRising && c.deltaAmount != null)
      .sort((a, b) => (b.deltaAmount ?? 0) - (a.deltaAmount ?? 0))[0];
    if (biggestRise && biggestRise.deltaAmount != null) {
      warnings.push({
        id: `cat-rising-${biggestRise.category.toLowerCase()}`,
        level: "info",
        title: `${biggestRise.category} up vs. previous period`,
        message: `You've committed ₹${Math.round(biggestRise.deltaAmount).toLocaleString("en-IN")} more on ${biggestRise.category} than during ${bounds.previousEquivalentLabel}.`,
      });
    }
  }

  // Savings target status
  if (savingsTargetPaise > 0 && remainingPaise >= savingsTargetPaise) {
    warnings.push({
      id: "savings-room",
      level: "info",
      title: "Savings target within reach",
      message: `Keeping additional spend under ${formatPaise(remainingPaise - savingsTargetPaise)} preserves your ${formatPaise(savingsTargetPaise)} savings target.`,
    });
  }

  // Deduplicate by ID just in case
  return [...new Map(warnings.map((w) => [w.id, w])).values()];
}
