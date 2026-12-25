# Zuno — Phase A Implementation Report

**Date:** 2026-12-25  
**Scope:** Engineering Stabilization & Data Integrity (no UI redesign, no Phase B features)

## 1. Summary of Changes

All five Phase A stabilization objectives were implemented with minimal, surgical changes to the existing Next.js 15 + SQLite (`better-sqlite3` + Drizzle ORM) architecture.

### Database Migrations

**No schema migration was required.** All fixes use existing foreign-key relationships (`purchase_history.order_id -> orders.id`) and existing columns (`orders.status`, `restock_items.dismissed`, `restock_items.snoozed_until`, `inventory.stock`). The live database (`data/zuno.db`) was not modified or migrated.

## 2. Order Cancellation & Data Integrity

**Problems identified:**
- `cancelOrder` checked order status outside the SQLite transaction (TOCTOU race allowing duplicate concurrent cancellations to double-restore inventory).
- `UPDATE orders SET status = 'cancelled'` lacked a status guard (`AND status IN ('placed', 'confirmed')`) and did not verify `changes === 1`.
- Cancelling an order did not recalculate or invalidate affected `restock_items`.
- `getBudgetSummary` excluded cancelled orders from `spent`, but `categorySpend` and `recentPurchases` queried `purchase_history` without filtering out cancelled orders.
- `recordPurchasesAndUpdateRestock` queried `purchase_history` without excluding cancelled orders.

**Fixes implemented:**
- `src/lib/orders.ts`:
  - Rewrote `cancelOrder` to run inside `sqlite.transaction(...).immediate()`.
  - Evaluates ownership (`WHERE id = ? AND user_id = ?`), idempotency (`if (row.status === "cancelled") return { ok: true, alreadyCancelled: true }`), and simulated fulfillment status atomically inside the write transaction.
  - Guards the status update with `AND status IN ('placed', 'confirmed')` and checks `updated.changes === 1`.
  - Restores inventory from `order_lines` exactly once.
  - Calls `recalculateRestockAfterCancellation(userId, orderId, nowIso)` within the same transaction.
- `src/lib/replenishment.ts`:
  - Updated `recordPurchasesAndUpdateRestock` to `innerJoin(orders)` and exclude `orders.status = 'cancelled'` when computing repeat-purchase intervals.
  - Added `recalculateRestockAfterCancellation`, which preserves all `purchase_history` rows for auditing:
    - If no non-cancelled purchases remain for a product, marks the reminder `dismissed = true, snoozedUntil = null`.
    - If earlier non-cancelled purchases remain, recalculates `estimatedDays`, `estimateSource` (preserving `userOverrideDays`), `lastPurchasedAt`, and `nextRestockAt` from those remaining purchases.
- `src/lib/budget.ts`:
  - Updated `getBudgetSummary` `histRows` query to `innerJoin(orders)` and filter `ne(schema.orders.status, "cancelled")`, excluding cancelled purchases from `categorySpend` and `recentPurchases`.
- `src/app/api/orders/[id]/route.ts`:
  - Returns HTTP `200` with `{ ok: true, alreadyCancelled: true }` for idempotent repeat cancellations, HTTP `404` when `reason === "not_found"`, and HTTP `409` when `reason === "too_late"`.

## 3. Inventory Concurrency & Overselling Prevention

**Problems identified:**
- `payAndPlaceOrder` used `UPDATE inventory SET stock = MAX(0, stock - ?)`, silently clamping stock to zero instead of rejecting insufficient stock.
- Transactions ran with default `DEFERRED` mode instead of `IMMEDIATE`.

**Fixes implemented:**
- `src/lib/orders.ts`:
  - Added `"insufficient_stock"` code to `CheckoutError`.
  - Changed inventory deduction to conditional SQL:
    `UPDATE inventory SET stock = stock - ? WHERE store_id = ? AND variant_id = ? AND stock >= ?`
  - Verifies `l.qty` is a positive integer and `stockResult.changes === 1`; otherwise throws `CheckoutError` inside the transaction.
  - Switched both `payAndPlaceOrder` and `cancelOrder` to `tx.immediate()` so concurrent writers serialize immediately under SQLite WAL mode.
  - On failure, the entire transaction rolls back (`payment_sessions` stays `open`, no `orders` / `order_lines` / `order_events` / `purchase_history` rows are written, and earlier item deductions revert).

## 4. API Security & CSRF / Origin Validation

**Problems identified:**
- `src/middleware.ts` was a no-op returning `NextResponse.next()`.
- State-changing `/api/*` routes relied only on `SameSite=Lax` cookies with no Origin validation.

**Fixes implemented:**
- `src/lib/security.ts` (Edge-compatible):
  - Leaves `GET`, `HEAD`, and `OPTIONS` requests untouched.
  - Does not blindly trust `Host` headers.
  - Validates `Origin` against an explicit allowlist derived from `APP_ORIGIN`, `NEXT_PUBLIC_APP_URL`, and `ALLOWED_ORIGINS` (defaulting to `http://localhost:3000` and `http://127.0.0.1:3000` when none are configured or outside production).
  - Rejects `Sec-Fetch-Site: cross-site`.
  - Handles missing `Origin` deliberately: checks `Referer` origin if present, permits `Sec-Fetch-Site: same-origin` for same-origin browser requests, permits constant-time-verified `Authorization: Bearer <INTERNAL_API_TOKEN>` for server-to-server integrations, and rejects all other missing-Origin unsafe requests with HTTP `403`.
- `src/middleware.ts`:
  - Enforces `validateRequestOrigin(req)` on all `/api/*` unsafe methods (`POST`, `PUT`, `PATCH`, `DELETE`).

## 5. Rate Limiter Improvement

**Problems identified:**
- `src/lib/rate-limit.ts` used an unbounded `Map<string, number[]>` with no expired-entry cleanup and no max-key bound.
- Coverage only included `login`, `signup`, `ai/chat`, and `ai/support`.

**Fixes implemented:**
- `src/lib/rate-limit.ts`:
  - Added opportunistic periodic expired-entry pruning (`pruneExpiredRateLimits`).
  - Added `DEFAULT_MAX_BUCKETS = 5000` with oldest-entry eviction (`enforceMaxBuckets`) to prevent unbounded memory growth.
  - Added `getClientIp(req)` helper and test/diagnostic helpers (`getRateLimitBucketCount`, `resetRateLimiter`).
  - Explicitly documented single-instance limitation in source header.
- `src/lib/http.ts`:
  - Added `tooManyRequests(retryAfterSec)` returning HTTP `429` with `Retry-After` header and a generic message.
- Applied consistently across:
  - `POST /api/auth/login` (15/min per IP)
  - `POST /api/auth/signup` (10/min per IP)
  - `POST /api/auth/logout` (30/min per IP)
  - `POST /api/checkout/session` (20/min per user)
  - `POST /api/checkout/pay` (15/min per user)
  - `POST /api/orders/[id]` (15/min per user)
  - `POST /api/addresses` & `DELETE /api/addresses` (30/min per user)
  - `PUT /api/budget` (30/min per user)
  - `PUT /api/goals` (30/min per user)
  - `PATCH /api/account` & `DELETE /api/account` (20/min per user)
  - `PATCH /api/replenishment/[id]` (30/min per user)
  - `POST /api/ai/chat` (30/min per user/IP)
  - `POST /api/ai/support` (20/min per user)
  - `POST /api/ai/search` (40/min per IP)
  - `POST /api/ai/substitutes` (40/min per IP)

## 6. Files Changed

### Modified
- `src/lib/orders.ts`
- `src/lib/budget.ts`
- `src/lib/replenishment.ts`
- `src/lib/rate-limit.ts`
- `src/lib/http.ts`
- `src/middleware.ts`
- `src/app/api/orders/[id]/route.ts`
- `src/app/api/checkout/session/route.ts`
- `src/app/api/checkout/pay/route.ts`
- `src/app/api/addresses/route.ts`
- `src/app/api/budget/route.ts`
- `src/app/api/goals/route.ts`
- `src/app/api/account/route.ts`
- `src/app/api/replenishment/[id]/route.ts`
- `src/app/api/auth/login/route.ts`
- `src/app/api/auth/signup/route.ts`
- `src/app/api/auth/logout/route.ts`
- `src/app/api/ai/chat/route.ts`
- `src/app/api/ai/support/route.ts`
- `src/app/api/ai/search/route.ts`
- `src/app/api/ai/substitutes/route.ts`

### Created
- `src/lib/security.ts`
- `src/lib/phase-a.test.ts`
- `docs/zuno-recovery/phase-a-preflight-report.md`
- `docs/zuno-recovery/phase-a-implementation-report.md`
- `docs/zuno-recovery/phase-a-test-report.md`
- `docs/zuno-recovery/phase-a-remaining-risks.md`
