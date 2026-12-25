# Phase C3.2 — Preflight Audit: Smart Restock Intelligence

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (Phase A, B, C1, C2, and C3.1 changes preserved intact)

## 1. Existing Restock Architecture

| Layer | File | Current Capability |
|---|---|---|
| Tables | `src/lib/db/schema.ts` | `restock_items`, `purchase_history`, `orders`, `variants`, `products`, `inventory`. |
| Service | `src/lib/replenishment.ts` | `recordPurchasesAndUpdateRestock()`, `getRestockReminders()`, `updateRestockReminder()`, `recalculateRestockAfterCancellation()`. |
| API | `src/app/api/replenishment/route.ts` & `[id]/route.ts` | `GET /api/replenishment` (returns persisted rows) and `PATCH /api/replenishment/[id]` (snooze, dismiss, disable, `overrideDays`). |
| UI | `src/app/restock/page.tsx` | Displays reminder rows, manual cycle override `<select>`, snooze/dismiss/disable, and live-priced `+ Add to basket` via `/api/cart/price`. |

## 2. Defects & Gaps Identified

1. **Mean instead of robust median interval:** `replenishment.ts` averages intervals (`sum / count`), which is easily skewed by a single holiday gap or bulk purchase.
2. **Variant / pack-size mixing:** Historical intervals group by `productId` only, mixing e.g. `500 ml` and `1 L` variants without normalization.
3. **In-progress orders treated as completed evidence:** `ne(schema.orders.status, "cancelled")` counts un-delivered (`placed`..`arrived`) orders in interval estimation.
4. **No explicit confidence levels or variability check:** No `low` / `medium` / `high` confidence tied to observed interval count and consistency.
5. **Fixed initial heuristic presented as a due date:** Single-purchase items get a hardcoded `estimateInitialRestockDays()` date instead of honestly displaying **Learning your shopping pattern** (`estimatedNextRestockAt: null`) unless the user sets a manual override.
6. **No restock status enum:** Missing `learning` | `upcoming` | `due_soon` | `overdue` | `unavailable`.
7. **No live catalog price/stock revalidation in `GET /api/replenishment`:** Prices and availability were only checked when clicking `+ Add to basket`.
8. **AI assistant lacks restock intelligence:** No `get_restock_predictions` tool or deterministic Q&A handler for *"Which products may I need to buy soon?"* or *"Which of my usual products are overdue?"*.

## 3. Minimal Safe Implementation Plan

1. **No database schema migration required.** All prediction signals are deterministically derived from `orders`, `purchase_history`, `restock_items`, `variants`, `products`, and `inventory`. Manual overrides (`restock_items.user_override_days`), `snoozed_until`, `dismissed`, and `disabled` remain preserved intact.
2. **Create `src/lib/restock/`:**
   - `config.ts`: Centralized thresholds (confidence criteria, status windows, valid interval bounds).
   - `predictor.ts`: Pure deterministic prediction engine (variant-grouped median interval, quantity-consistency note, confidence level `low | medium | high`, restock status `learning | upcoming | due_soon | overdue | unavailable`, human-readable evidence explanations, safe timestamp handling rejecting invalid & future dates).
   - `index.ts`: Server-side orchestrator `getSmartRestockPredictions(userId, opts)` loading completed (`delivered`) non-cancelled purchases, joining manual `restock_items` overrides, and revalidating live store stock/pricing.
3. **Preserve existing `src/lib/replenishment.ts` behavior** (so all Phase A cancellation/idempotency tests continue passing with zero regressions).
4. **Extend `GET /api/replenishment`** to include live-revalidated `predictions` alongside backward-compatible `reminders` (and add rate limiting).
5. **Upgrade `src/app/restock/page.tsx`** to display honest **Learning**, **Upcoming**, **Due soon**, **Overdue**, and **Unavailable** statuses, confidence badges (`Low` / `Medium` / `High` / `Manual`), observed interval evidence, live price & stock, and clear manual override controls.
6. **Extend `src/lib/ai/shopping-agent.ts`** with `get_restock_predictions` tool and deterministic restock Q&A handler.
7. **Write comprehensive test suite (`src/lib/restock/restock.test.ts`).**
