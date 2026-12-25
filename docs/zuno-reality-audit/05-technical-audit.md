# Zuno — Technical Audit

## 1. Architecture & Stack Reality

- **Framework:** Next.js `15.5.4` (App Router), React `19.1.0`, TypeScript (strict), Tailwind CSS v4 (`@tailwindcss/postcss`).
- **Database:** SQLite via `better-sqlite3` (`13.2.0`), Drizzle ORM (`0.45.4`), SQLite FTS5 (`products_fts` kept synced via `AFTER INSERT/DELETE/UPDATE` triggers). WAL mode & `foreign_keys = ON` enabled in `src/lib/db/index.ts`.
- **Supabase:** Fully removed — zero package dependencies or source imports remain.
- **Validation:** Zod `4.6.7` via `parseBody()` helper in `src/lib/http.ts`.
- **AI SDKs:** `@langchain/anthropic`, `@langchain/core`, `@langchain/langgraph` (optional; deterministic fallback active when `ANTHROPIC_API_KEY` is unset).
- **Package/Branding Debt:**
  - `package.json` `"name": "tezly"` (old brand).
  - `src/app/globals.css` header comment still references *"Tezly"*.
  - `docs/DESIGN_SYSTEM.md` still references old `#0D6E4E` + `Inter` palette.
  - `LOCATION_COOKIE = "tz_loc"` and `localStorage` keys `"tz_cart_v1"` / `"tz_cart_extras_v1"` retain `tz_` prefix.
- **Git Hygiene:** `git status -s` shows **113 uncommitted entries** — substantial refactoring and feature additions are not yet committed.

## 2. Database Schema & Integrity (`src/lib/db/schema.ts`, `src/lib/db/index.ts`)

21 SQLite tables + 1 FTS5 virtual table (`products_fts`). Live row counts verified via `npx tsx scripts/check-setup.ts`:
- Catalog: `stores` (4), `categories` (49), `products` (191), `variants` (208), `inventory` (790), `pricing_rules` (1), `riders` (8), `products_fts` (191).
- User data: `users` (1), `sessions` (1), `user_preferences` (1).
- Empty operational tables: `addresses`, `orders`, `order_lines`, `order_events`, `support_tickets`, `user_goals`, `budgets`, `purchase_history`, `restock_items`, `ai_conversations`, `ai_messages`, `in_app_notifications` (all 0).

**Integrity findings:**
1. **No cancellation reversal:** `cancelOrder()` in `src/lib/orders.ts` does not delete or mark cancelled rows in `purchase_history` or recompute `restock_items`.
2. **Inventory oversell risk:** `payAndPlaceOrder()` runs `UPDATE inventory SET stock = MAX(0, stock - ?) WHERE store_id = ? AND variant_id = ?` without checking `AND stock >= ?`.
3. **Dead table / unused column:** `in_app_notifications` has zero writers/readers; `user_preferences.preferred_categories` is never read in recommendation logic.
4. **No migration history yet:** `drizzle.config.ts` exists, but schema is applied imperatively via `CREATE TABLE IF NOT EXISTS` in `applySchema()`.
5. **AI message schema too narrow:** `ai_messages` stores only `(role, content, created_at)` with no JSON column for `products` cards or `toolsUsed` metadata.

## 3. API Routes & User Isolation Audit

All 23 API route handlers under `src/app/api/` were inspected:

| Route | Auth Required | User Isolation | Notes / Issues |
|---|---|---|---|
| `POST /api/auth/signup` | Public | N/A | Rate-limited (10/min/IP). No email verification. |
| `POST /api/auth/login` | Public | N/A | Rate-limited (15/min/IP). Timing-safe `scrypt` verify. |
| `POST /api/auth/logout` | Cookie | Session revoke | Deletes session row & clears cookie. |
| `GET /api/auth/me` | Cookie | Own user | Returns session user or null. |
| `GET/PATCH/DELETE /api/account` | Yes (401) | `eq(users.id, user.id)` | Clean cascade delete with `{ confirmation: "DELETE" }`. Missing password change. |
| `GET/POST/DELETE /api/addresses` | Yes (401) | `eq(addresses.userId, user.id)` | Missing `PATCH` (edit address). |
| `GET/PUT /api/goals` | Yes (401) | `user.id` scoped | Cleanly saves goals, prefs, and optional budget. |
| `GET/PUT /api/budget` | Yes (401) | `user.id` scoped | Reconcile `spent` vs `categorySpend` mismatch. |
| `GET /api/replenishment` | Yes (401) | `user.id` scoped | Supports `?all=1`. |
| `PATCH /api/replenishment/[id]` | Yes (401) | `and(eq(id), eq(userId))` | Clean ownership check. |
| `POST /api/checkout/session` | Yes (401) | `and(eq(id), eq(userId))` | Verifies address ownership & server pricing. |
| `POST /api/checkout/pay` | Yes (401) | `user_id` scoped | Double-spend guard (`status = 'open'`). Needs `stock >= qty` guard. |
| `GET/POST /api/orders/[id]` | Yes (401) | `and(eq(id), eq(userId))` | `POST` cancels before packing; needs `purchase_history`/restock rollback. |
| `POST /api/ai/chat` | Optional | `userId ?? ip` RL | Allows guest chat without auth. Rate-limited (30/min). |
| `GET/DELETE /api/ai/history` | Yes (401) | `user-${user.id}` + `userId` check | Single hardcoded thread; loses product cards. |
| `POST /api/ai/search` | Public | N/A | Uses location cookie (`409 needs_location` if unset). |
| `POST /api/ai/substitutes` | Public | N/A | Fallback works without API key. |
| `POST /api/ai/support` | Yes (401) | `getOrder(user.id, orderId)` | Rate-limited (20/min). **Has fallback, but UI hides button.** |
| `POST /api/cart/price` | Public | N/A | Server-authoritative pricing from `tz_loc`. |
| `POST /api/location` | Public | Cookie `tz_loc` | Sets location cookie (`sameSite: "lax"`). |
| `GET /api/search` | Public | N/A | FTS5 keyword search & suggest. |
| `GET /api/layout/home` | Public | N/A | Server-driven block JSON endpoint. |
| `GET /api/health` | Public | N/A | Exposes DB table counts & AI mode (no secrets). |

## 4. Security Findings

- **Good practices:**
  - Salted `scrypt` password hashing with `crypto.timingSafeEqual`.
  - Session tokens hashed with SHA-256 in SQLite; cookies set `httpOnly`, `sameSite: "lax"`, `secure` in production.
  - Parameterized Drizzle ORM / `better-sqlite3` prepared statements (no SQL injection found).
  - Zod input validation on request bodies.
  - No API keys or secrets exposed in client bundles or docs.
- **Security gaps:**
  1. **No Origin / CSRF verification** — `src/middleware.ts` is a complete no-op (`return NextResponse.next()`). State-changing routes rely solely on `SameSite=Lax`.
  2. **Unbounded in-memory rate limiter (`src/lib/rate-limit.ts`)** — `buckets` Map never evicts expired keys (memory leak risk over long uptime) and resets on restart / doesn't work across multiple instances.
  3. **Inconsistent rate limiting** — Auth (`signup`, `login`) and AI (`chat`, `support`) have rate limits, but `/api/ai/search`, `/api/search`, `/api/checkout/session`, `/api/checkout/pay`, and `/api/addresses` do not.
  4. **No account recovery / password change / email verification.**
  5. **Minor code hygiene:** `import { eq } from "drizzle-orm";` sits at line 510 of `src/lib/ai/shopping-agent.ts` right above `saveConversationMessage`.

## 5. Testing Coverage

- **Verified passing:** `npm run typecheck`, `npm run lint`, `npm test` (5 suites, 19 tests):
  - `src/lib/pricing.test.ts` (8 tests)
  - `src/lib/orderSim.test.ts` (3 tests)
  - `src/lib/zuno.test.ts` (4 tests)
  - `src/lib/ai/graph.test.ts` (1 test)
  - `src/lib/ai/recipe.test.ts` (3 tests)
- **Untested:**
  - Zero API route integration tests (auth, checkout, cancel rollback, budget reconciliation, account deletion).
  - Zero component tests or React Testing Library coverage.
  - Zero Playwright / E2E browser tests across desktop, tablet, and mobile.
  - Zero live LLM tests (`ANTHROPIC_API_KEY` empty).
