# Phase C3.2 — Implementation Report: Smart Restock Intelligence

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Database:** SQLite (`better-sqlite3` + Drizzle ORM) — **zero schema changes required**.

## 1. Summary of Changes

Phase C3.2 replaces mean-based, product-level fixed reminders with a deterministic, variant-aware, explainable **purchase-interval prediction engine** (`src/lib/restock/`), integrated into `GET /api/replenishment`, `/restock`, and the AI shopping assistant.

### Key Capabilities Delivered

1. **Deterministic Prediction Engine (`src/lib/restock/`)**
   - `config.ts`: Centralized thresholds (`minIntervalDays = 1`, `maxIntervalDays = 180`, `dueSoonThresholdDays = 3`, `mediumConfidenceMinIntervals = 2`, `highConfidenceMinIntervals = 3`, MAD/median relative spread caps `0.30` / `0.60`, `predictionVersion = "median_variant_v1"`).
   - `predictor.ts`: Pure deterministic function `computeRestockPredictions()`:
     - Groups strictly by `(productId, variantId)` so pack sizes (`500 g` vs `1 kg`) are never mixed.
     - Filters strictly to **completed (`delivered`)** orders — excludes `cancelled`, in-progress (`placed`..`arrived`), invalid timestamps, and future-dated timestamps.
     - Computes **robust median** inter-purchase interval (calendar days in local timezone).
     - Detects **quantity inconsistency** (`maxQty / minQty >= 2`) and lowers confidence accordingly.
     - Assigns honest confidence levels (`low`, `medium`, `high`, `manual`) — **never invents confidence percentages** and never gives a single purchase high confidence.
     - Returns explicit **`learning`** status with `estimatedNextRestockAt: null` when history is insufficient (no fabricated depletion dates).
     - Supports statuses: `learning`, `upcoming`, `due_soon`, `overdue`, `unavailable`.
     - Keeps manual overrides (`userOverrideDays`) separate from observed `typicalIntervalDays`.
   - `index.ts`: Server-side SQLite orchestrator `getSmartRestockPredictions()` joining `purchase_history` → `orders` (`status = 'delivered'`) → `products`, merging `restock_items` manual overrides, and revalidating live `inventory` stock/prices in a single batched query (zero N+1).

2. **API Integration**
   - [route.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/api/replenishment/route.ts): Adds rate limiting (`restock-read:${user.id}`, 60 req/min) and returns live-revalidated `predictions` alongside backward-compatible `reminders`.
   - Existing `PATCH /api/replenishment/[id]` preserved intact for manual overrides, snooze, dismiss, and disable.

3. **Restock UI Upgrade**
   - [restock/page.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/restock/page.tsx): Displays status badges (`Overdue`, `Due in ~Nd`, `In ~Nd`, `Learning`, `Unavailable`), confidence badges (`High confidence`, `Medium confidence`, `Low confidence`, `Your schedule`), plain-language evidence explanations, last purchased date, typical median interval, estimated restock date (only when supported), live store price, out-of-stock button protection, and manual cycle override controls.
   - Falls back cleanly with an honest notice when orders are still in progress.

4. **AI Assistant Integration**
   - [shopping-agent.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/ai/shopping-agent.ts): Added `get_restock_predictions` tool (alongside existing `get_budget_insights` tool) and a deterministic restock Q&A handler answering *"Which products may I need to buy soon?"*, *"Which of my usual products are overdue?"*, *"Why is Zuno suggesting …?"* directly from `getSmartRestockPredictions()`.

## 2. Files Created / Modified

### New Files
- `src/lib/restock/config.ts`
- `src/lib/restock/predictor.ts`
- `src/lib/restock/index.ts`
- `src/lib/restock/restock.test.ts`
- `docs/zuno-recovery/phase-c3-2-preflight-audit.md`
- `docs/zuno-recovery/phase-c3-2-implementation-report.md`
- `docs/zuno-recovery/phase-c3-2-test-report.md`
- `docs/zuno-recovery/phase-c3-2-remaining-risks.md`

### Modified Files
- `src/app/api/replenishment/route.ts`
- `src/app/restock/page.tsx`
- `src/lib/ai/shopping-agent.ts`

## 3. Database Changes

None. All prediction signals are computed dynamically from existing SQLite tables (`orders`, `purchase_history`, `restock_items`, `variants`, `products`, `inventory`).
