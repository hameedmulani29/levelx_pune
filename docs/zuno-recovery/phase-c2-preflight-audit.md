# Phase C2 — Preflight Audit: Budget Intelligence & Financial Insights

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (existing Phase A, Phase B, and Phase C1 changes preserved intact)

## 1. Repository & Safety Check

- Database: SQLite via `better-sqlite3` + Drizzle ORM (`data/zuno.db`).
- **No database schema changes required.** Existing tables (`budgets`, `orders`, `purchase_history`, `categories`, `products`, `variants`, `inventory`) hold all authoritative financial records.
- Unit & integration tests use isolated in-memory SQLite databases (`setTestDatabase(new Database(":memory:"))`).
- Existing Phase A protections (Origin/CSRF middleware, rate limiting, atomic checkout transactions, stock guards, idempotent cancellations) remain untouched.

## 2. Existing Financial Architecture

| Component | File | Current Capability |
|---|---|---|
| Budget storage | `src/lib/db/schema.ts` (`budgets`) | Stores `userId`, `period` (`weekly` \| `monthly`), `amount`, `savingsTarget`, `categoryBudgets` (JSON). |
| Budget service | `src/lib/budget.ts` | `saveBudget()`, `getBudgetSummary()`. Sums non-cancelled `orders.bill.grandTotal` since period start. |
| Budget API | `src/app/api/budget/route.ts` | Authenticated `GET` and `PUT /api/budget` with Zod validation and rate limiting (`budget:${userId}`). |
| Budget UI | `src/app/budget/page.tsx` | Editor for period/amount/savings/category budgets, overview card, flat progress bar, text insights, category bars, recent purchases. |
| AI assistant | `src/lib/ai/shopping-agent.ts` | LangGraph agent + deterministic fallback; has search/cart/recipe/orders tools, **no** financial insights tool or budget Q&A handler. |

## 3. Gaps & Defects Identified

1. **Floating-point currency arithmetic:** `getBudgetSummary()` accumulates `grandTotal` and `qty * unitPrice` using raw JS floating-point numbers. Phase C2 introduces integer **paise** arithmetic (`src/lib/finance/money.ts`).
2. **Committed vs. completed spending not distinguished:** A single `spent` number aggregates all non-cancelled orders. It does not separate:
   - `committedSpending` (all non-cancelled orders: `placed`, `confirmed`, `packing`, `out_for_delivery`, `arrived`, `delivered`)
   - `completedSpending` (`delivered` only)
   - `inProgressSpending` (non-cancelled, non-delivered)
   - `cancelledExcluded` (cancelled orders count & total, explicitly excluded)
3. **Incomplete period metadata:** Only `periodStart` is computed. Missing `periodEnd`, `daysTotal`, `daysElapsed`, `daysRemaining`, daily spending series, and honest **equivalent partial-period comparison** against the previous week/month.
4. **No spending projections or trend analysis:** No daily average spending, no daily trend buckets, no category delta vs. previous equivalent period, and no clearly labeled projection estimate.
5. **No structured warnings or thresholds:** Only untyped `insights: string[]`. No centralized warning thresholds (`info` | `caution` | `high` | `exceeded`), deduplication, or severity badges.
6. **No actionable catalog-grounded savings suggestions:** No detection of high-share categories, rising categories, repeated purchases, or genuine cheaper in-stock alternatives from SQLite.
7. **Stale category name in `src/app/budget/page.tsx`:** `CATEGORY_BUDGET_KEYS` contains `"Breakfast & Instant Food"`, which does not exist in the catalog (actual categories: `"Tea, Coffee & Breakfast"`, `"Instant & Frozen Food"`).
8. **AI assistant missing deterministic budget Q&A:** Cannot answer *"How much have I spent this month?"*, *"Where does most of my money go?"*, *"Am I likely to exceed my budget?"*, *"How much can I spend for the rest of this week?"*, or *"Which category increased the most?"*.
9. **Note on order total vs. category sum:** `orders.bill.grandTotal` is authoritative (includes delivery, handling, small-cart, surge, tip, donation). `purchase_history` tracks line-item prices (`qty * unitPrice`) and is used strictly for category breakdowns — never summed to replace `grandTotal` and never double-counted.

## 4. Implementation Strategy

1. **Create `src/lib/finance/`** (server-only, deterministic, integer paise arithmetic, zero new dependencies, zero schema migrations):
   - `money.ts`: Integer paise conversion, safe arithmetic, formatting, and percentage helpers.
   - `config.ts`: Centralized warning thresholds, category concentration rules, minimum-data rules for projections, and period calculation helpers (local timezone, Monday-start weeks, exact month lengths).
   - `insights.ts`: Deterministic warning generator, spending trend comparisons, projection estimator (clearly labeled as estimate with assumptions), and actionable savings suggestions grounded in actual SQLite catalog prices.
   - `index.ts`: Orchestrator `getFinancialInsights(userId, opts?)` combining authoritative `orders` totals, deduplicated `purchase_history` category breakdowns, equivalent previous-period comparison, daily trend series, warnings, and savings suggestions.
2. **Preserve backward compatibility in `src/lib/budget.ts`:**
   - Update `getBudgetSummary()` to delegate financial math to `src/lib/finance/` using integer paise, keeping every existing property intact (`spent` mirrors `committedSpending` for backward compatibility).
3. **Extend `GET /api/budget` (and add optional `?period=` / `?insights=1` support with Zod validation) and keep `PUT /api/budget` intact.**
4. **Upgrade `src/app/budget/page.tsx`:**
   - Fix `CATEGORY_BUDGET_KEYS` to use exact catalog names.
   - Clearly distinguish **Committed spending**, **Completed**, **In progress**, and **Remaining** (plus note on excluded cancelled orders and unchecked-out cart).
   - Add responsive daily spending **trend bar chart** (pure SVG/CSS driven strictly by actual data, zero external charting bloat).
   - Add **previous equivalent period** comparison badges with explicit date labels.
   - Add **structured warnings** (severity-colored: info / caution / high / exceeded).
   - Add **actionable savings suggestions** (with real in-stock catalog alternatives when a store location is set).
   - Keep existing budget editor, AI prompt shortcut, category progress bars, and recent activity.
5. **Extend `src/lib/ai/shopping-agent.ts`:**
   - Add `get_budget_insights` tool for the LLM agent.
   - Add deterministic budget Q&A handler in `runDeterministicAssistant()` answering spend, top category, exceed-likelihood, remaining allowance, rising category, and cost-reduction questions using `getFinancialInsights()`.
6. **Add comprehensive test suite (`src/lib/finance/finance.test.ts`):**
   - Covers all 30 test areas specified (paise precision, committed vs. completed, cancelled/pending, period boundaries, month lengths, week boundaries, zero/exhausted budget, category aggregation, no double-counting, trends, warnings, projections, savings suggestions, API auth/isolation/validation/rate-limit/Origin, and regressions).

## 5. Risks & Mitigations

- **Order-level vs. item-level totals:** `orders.bill.grandTotal` includes fees/tips, whereas `purchase_history` sums `qty * unitPrice`. Explicitly noted in both the data contract and UI caption so users understand why category subtotals reflect item spend only.
- **Unchecked-out cart spend:** Intentionally excluded from server-side financial totals because cart lives client-side; clearly noted in UI and API response (`uncheckedCartIncluded: false`).
- **Insufficient history for projections/comparisons:** When elapsed days `< 2` or previous period has zero orders, comparisons/projections are honestly flagged as unavailable or low-confidence estimates rather than extrapolated wildly.
