# Phase C3.5.1 — Checkout & Cancellation Live Verification Report

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Verdict:** **PASS**

## 1. Exact API Contracts Confirmed

| Endpoint | Method | Body Schema | Source |
|---|---|---|---|
| `/api/checkout/session` | `POST` | `{ addressId: int, lines: [{ variantId, qty }], tip?: number, donate?: boolean }` | `src/app/api/checkout/session/route.ts` |
| `/api/checkout/pay` | `POST` | `{ sessionId: uuid, method: "UPI" \| "Card" \| "Netbanking" \| "Cash", outcome?: "success" \| "fail" }` | `src/app/api/checkout/pay/route.ts` |
| `/api/orders/[id]` | `GET` | — (returns order detail owned by session user) | `src/app/api/orders/[id]/route.ts` |
| `/api/orders/[id]` | `POST` | — (cancels eligible order before packing; idempotent) | `src/app/api/orders/[id]/route.ts` |

**Previous C3.5 script mistake resolved:** Sent `paymentMode` instead of `method` to `/api/checkout/pay`, and sent `DELETE` instead of `POST` to `/api/orders/[id]`. No application code defects were found or modified.

## 2. Live Browser Verification Evidence

**Environment:** Real headless Google Chrome (`Chrome/159.0.8154.113`) via CDP against isolated Next.js production server (`http://localhost:3101`) using temporary SQLite database `scratch/qa-checkout-zuno.db` (`data/zuno.db` untouched).

### Product & Order Lifecycle
- **User:** `alice-c351@example.com` (store `1`, address `1`, monthly budget `₹3,000`)
- **Product:** `Coriander Leaves` (`productId: 30`, `variantId: 39`, unit price `₹12`, qty `2`)
- **Server-priced cart total:** `₹107`
- **Checkout session:** `POST /api/checkout/session` → `200`
- **Checkout payment:** `POST /api/checkout/pay` (`{ method: "UPI", outcome: "success" }`) → `200` (`orderId: 1`)
- **Order status after place:** `"placed"` (`grandTotal: 107`)

### Inventory Integrity (Verified Directly in SQLite)
| Stage | Stock (`store_id=1, variant_id=39`) |
|---|---|
| Before checkout | **`40`** |
| After checkout (qty `2`) | **`38`** (`-2`) |
| After cancel #1 + cancel #2 | **`40`** (restored **exactly once**) |

### Budget, Purchase History & Restock Consistency
| Check | After Place | After Cancel |
|---|---|---|
| `committedSpending` | `₹107` (`1` order) | **`₹0`** |
| `cancelledExcluded` | `count: 0` | **`{ count: 1, amount: 107, amountPaise: 10700 }`** |
| `purchase_history` rows (audit) | `1` | **`1`** (preserved) |
| Legacy `restockReminders` | `1` | **`0`** (invalidated) |
| C3.2 `restockPredictions` | `0` | **`0`** (in-progress/cancelled excluded) |

### Idempotency, Notifications & Ownership Security
- **Cancel #1:** `POST /api/orders/1` → `200 {"ok":true}`
- **Cancel #2 (duplicate):** `POST /api/orders/1` → `200 {"ok":true,"alreadyCancelled":true}`
- **Order notifications created:** `["Order cancelled", "Order placed"]` (no duplicates)
- **Cross-user protection (`bob-c351@example.com`):**
  - `POST /api/orders/1` → **`404`**
  - `GET /api/orders/1` → **`404`**

## 3. Regression Verification

Executed against `d:\LevelX-PUNE\tezlt-rea-blinkit`:
- `npm run typecheck`: **PASS** (exit `0`) — unchanged since C3.5 clean check
- `npm run lint`: **PASS** (exit `0`, 0 errors, 0 warnings) — unchanged since C3.5 clean check
- `npm test`: **PASS** — 13/13 test files, **84/84 tests passed**
- `npm run build`: **PASS** — 44/44 routes compiled

## 4. Verdict

**PASS** — Complete live browser checkout, server pricing, inventory deduction/restoration, budget exclusion, purchase-history audit retention, restock consistency, duplicate-cancel idempotency, notification generation, and cross-user ownership protection are all verified against an isolated SQLite database. Zero application code changes were required.
