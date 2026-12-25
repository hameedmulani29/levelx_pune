import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import { getFinancialInsights, type BudgetPeriod, type FinancialInsights } from "./finance";

/**
 * Backward-compatible BudgetSummary extended with Phase C2 FinancialInsights.
 * `spent` mirrors `committedSpending` (authoritative non-cancelled order totals).
 */
export interface BudgetSummary extends FinancialInsights {
  spent: number;
  periodStart: string;
}

export function saveBudget(
  userId: string,
  input: {
    period: BudgetPeriod;
    amount: number;
    savingsTarget?: number;
    categoryBudgets?: Record<string, number>;
  },
) {
  const db = getDb();
  const now = new Date().toISOString();
  const amount = Math.max(0, Math.min(500_000, Math.round(input.amount)));
  const savingsTarget = Math.max(0, Math.min(amount, Math.round(input.savingsTarget ?? 0)));
  const cleanCatBudgets: Record<string, number> = {};
  for (const [k, v] of Object.entries(input.categoryBudgets ?? {})) {
    if (k.trim() && Number.isFinite(v) && v >= 0) cleanCatBudgets[k.trim()] = Math.round(v);
  }

  const existing = db.select().from(schema.budgets).where(eq(schema.budgets.userId, userId)).get();
  if (existing) {
    db.update(schema.budgets)
      .set({
        period: input.period,
        amount,
        savingsTarget,
        categoryBudgets: JSON.stringify(cleanCatBudgets),
        updatedAt: now,
      })
      .where(eq(schema.budgets.userId, userId))
      .run();
  } else {
    db.insert(schema.budgets)
      .values({
        userId,
        period: input.period,
        amount,
        savingsTarget,
        categoryBudgets: JSON.stringify(cleanCatBudgets),
        updatedAt: now,
      })
      .run();
  }
  return getBudgetSummary(userId);
}

/**
 * Deterministic spending calculation strictly from non-cancelled orders & purchase_history
 * using integer-paise arithmetic via `src/lib/finance/`.
 */
export function getBudgetSummary(
  userId: string,
  opts: { periodOverride?: BudgetPeriod; storeId?: number | null; now?: Date } = {},
): BudgetSummary {
  const fin = getFinancialInsights(userId, opts);
  return {
    ...fin,
    spent: fin.committedSpending,
    periodStart: fin.periodBounds.start,
  };
}
