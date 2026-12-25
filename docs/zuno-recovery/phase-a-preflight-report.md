# Zuno — Phase A Preflight Report

**Date:** 2026-12-25  
**Repository:** `d:\LevelX-PUNE\tezlt-rea-blinkit`  
**Branch:** `main`  
**Latest commits:**
- `e18c4f4` first commit
- `8969975` Initial commit from Create Next App

## 1. Initial Git Status

- **Total status entries:** 114
- **Modified (unstaged):** 45
- **Deleted (unstaged):** 15 (legacy Supabase files, unused default SVGs/docs)
- **Untracked:** 54 (new SQLite/Drizzle layer, auth, goals, budget, replenishment, AI, UI, docs)
- **Staged:** 0

Snapshots saved outside the working tree at:
- `C:\Users\ASUS\.gemini\antigravity\brain\8a5220fc-b9be-4477-8cdd-17b2550e8062\scratch\phase-a-backup\git-status-initial.txt`
- `C:\Users\ASUS\.gemini\antigravity\brain\8a5220fc-b9be-4477-8cdd-17b2550e8062\scratch\phase-a-backup\git-diff-initial.patch` (881,834 bytes)

No `git reset --hard`, `git clean -fd`, or blind commits were performed.

## 2. Database Location & Backup Status

- **Path:** `d:\LevelX-PUNE\tezlt-rea-blinkit\data\zuno.db`
- **Size:** 368,640 bytes
- **Journal mode:** `wal`
- **Active `-wal` / `-shm` files at inspection:** None present on disk
- **Backup method:** SQLite Online Backup API (`better-sqlite3` `db.backup()`)
- **Backup path:** `C:\Users\ASUS\.gemini\antigravity\brain\8a5220fc-b9be-4477-8cdd-17b2550e8062\scratch\phase-a-backup\zuno.db.backup`
- **Backup size:** 368,640 bytes
- **Backup integrity check:** `PRAGMA integrity_check` returned `ok`

### Live Database Row Counts (Pre-Phase A)

| Table | Rows |
|---|---:|
| `categories` | 49 |
| `inventory` | 790 |
| `pricing_rules` | 1 |
| `products` | 191 |
| `products_fts` | 191 |
| `riders` | 8 |
| `sessions` | 1 |
| `stores` | 4 |
| `user_preferences` | 1 |
| `users` | 1 |
| `variants` | 208 |
| All transactional tables (`orders`, `order_lines`, `order_events`, `purchase_history`, `restock_items`, `payment_sessions`, `addresses`, `budgets`, `user_goals`, `support_tickets`, `ai_conversations`, `ai_messages`, `in_app_notifications`) | 0 |

The database contains 1 user account (`users`), 1 active session (`sessions`), 1 `user_preferences` record, and full seeded catalogue data. It will **not** be wiped, replaced, or used by tests.

## 3. Environment File Protection

- `.gitignore` excludes `.env*` (except `!.env.example`), `/data/`, `*.db`, `*.db-wal`, and `*.db-shm`.
- `.env.local` exists and was inspected for key names only (no secret values exposed):
  - `ANTHROPIC_API_KEY`: empty
  - `ORDER_SIM_SECONDS`: set (length 2)
  - Note: `.env.local` still contains legacy Supabase comments, which were left untouched.

## 4. Existing Test Commands (`package.json`)

- `npm run typecheck` → `tsc --noEmit`
- `npm run lint` → `eslint`
- `npm test` → `vitest run` (`src/**/*.test.ts`, node environment)
- `npm run build` → `next build`
- `npm run check:setup` → `tsx scripts/check-setup.ts`

## 5. Verified Audit Findings (Against Current Code)

1. **Order cancellation & data integrity (`src/lib/orders.ts`, `src/lib/budget.ts`, `src/lib/replenishment.ts`):**
   - `cancelOrder` checks status outside the SQLite transaction (TOCTOU race) and executes `UPDATE orders SET status = 'cancelled' WHERE id = ? AND user_id = ?` without guarding `AND status IN ('placed', 'confirmed')` or verifying `changes === 1`.
   - `cancelOrder` does not recalculate or invalidate `restock_items` affected by the cancelled order.
   - `getBudgetSummary` excludes cancelled orders from `spent`, but `categorySpend` and `recentPurchases` query `purchase_history` without excluding cancelled orders.
   - `recordPurchasesAndUpdateRestock` queries `purchase_history` without excluding cancelled orders.
2. **Inventory concurrency & overselling (`src/lib/orders.ts`):**
   - `payAndPlaceOrder` uses `UPDATE inventory SET stock = MAX(0, stock - ?) WHERE store_id = ? AND variant_id = ?`, silently clamping to zero instead of conditionally rejecting insufficient stock.
   - Uses default `DEFERRED` transaction mode instead of `IMMEDIATE`.
3. **CSRF / Origin validation (`src/middleware.ts`, API routes):**
   - `src/middleware.ts` is a no-op (`NextResponse.next()`).
   - State-changing API routes rely solely on `SameSite=Lax` cookies with no `Origin` header validation.
4. **Rate limiting (`src/lib/rate-limit.ts`, API routes):**
   - Uses an unbounded in-memory `Map<string, number[]>` with no periodic cleanup of expired entries and no max-key cap.
   - Coverage is limited to `login`, `signup`, `ai/chat`, and `ai/support`; checkout, order cancel, AI search/substitutes, account mutations, budget, goals, addresses, and replenishment lack rate limits.

## 6. Files Requiring Special Protection

- `data/zuno.db` (existing user & catalogue data)
- `.env.local` (local environment configuration)
- All existing design system / UI files (`src/app/globals.css`, `src/components/**`, page layouts) — out of scope for Phase A
- Existing uncommitted docs and reality-audit reports under `docs/`
