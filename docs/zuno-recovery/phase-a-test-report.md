# Zuno — Phase A Test Report

**Date:** 2026-12-25  
**Test Database:** Isolated in-memory SQLite (`new Database(":memory:")`) — live `data/zuno.db` was never used for tests.

## 1. Regression Commands

| Command | Result | Status |
|---|---|---|
| `npm run typecheck` (`tsc --noEmit`) | Exit code `0`, 0 errors | PASS |
| `npm run lint` (`eslint`) | Exit code `0`, 0 errors/warnings | PASS |
| `npm test` (`vitest run`) | Exit code `0`, 6 test files passed, 33 tests passed (7.70s) | PASS |
| `npm run build` (`next build`) | Exit code `0`, compiled in 26.2s, Edge Middleware `35.1 kB` | PASS |

## 2. Existing Test Suites

| File | Tests | Result |
|---|---:|---|
| `src/lib/pricing.test.ts` | 8 | PASS |
| `src/lib/orderSim.test.ts` | 3 | PASS |
| `src/lib/zuno.test.ts` | 4 | PASS |
| `src/lib/ai/recipe.test.ts` | 3 | PASS |
| `src/lib/ai/graph.test.ts` | 1 | PASS |

## 3. New Phase A Integration Tests (`src/lib/phase-a.test.ts` — 14 tests)

### A. Order Cancellation & Data Integrity

| Test Name | Purpose | Expected | Actual | Status |
|---|---|---|---|---|
| `cancels an eligible order atomically, restores stock once, preserves history, and excludes from budget & restock` | End-to-end checkout → cancel flow | Stock restored (8→10), budget `spent`/`categorySpend`/`recentPurchases` = 0, active restock = 0, `purchase_history` row preserved (1), order status `cancelled` | Matched expected | PASS |
| `handles duplicate cancellation requests idempotently without double-restoring inventory` | Repeat cancel request safety | 1st `{ ok: true }`, 2nd `{ ok: true, alreadyCancelled: true }`, stock back to 10 (not 13), 1 `cancelled` event | Matched expected | PASS |
| `rejects cancellation for ineligible statuses and other users` | Ownership + status gating | Other user gets `not_found`, `packing` order gets `too_late`, stock unchanged | Matched expected | PASS |
| `recalculates restock reminder from remaining non-cancelled order when a newer order is cancelled` | Multi-order restock integrity | Cancelling newer order recalculates reminder from earlier active order | Matched expected | PASS |
| `rolls back entire cancellation transaction when a DB write fails mid-flight` | Transaction atomicity via SQLite trigger failure | Throws error; status stays `placed`, stock stays 8, reminder remains active | Matched expected | PASS |

### B. Inventory Concurrency & Overselling Prevention

| Test Name | Purpose | Expected | Actual | Status |
|---|---|---|---|---|
| `rejects checkout when stock is insufficient and never drives inventory negative` | Conditional stock update | Throws `CheckoutError`, stock remains 1, no order/history created, session stays `open` | Matched expected | PASS |
| `rolls back multi-item checkout completely if the second item runs out of stock` | Multi-item atomicity | Throws `insufficient_stock`, item 1 restored to 5, item 2 remains 1, 0 orders/lines/history | Matched expected | PASS |
| `prevents overselling across competing payment sessions` | Competing checkout sessions for stock=2 | Exactly 1 fulfilled, 1 rejected, final stock = 0 | Matched expected | PASS |

### C. CSRF / Origin Validation

| Test Name | Purpose | Expected | Actual | Status |
|---|---|---|---|---|
| `allows valid application Origin and rejects untrusted external Origin` | Exact origin allowlist | Valid allowed, external rejected (`untrusted_origin`) | Matched expected | PASS |
| `does not blindly trust spoofed Host headers` | Anti-Host-spoofing | Spoofed `Host`/`Origin` rejected | Matched expected | PASS |
| `rejects missing Origin unless explicit same-origin or valid internal token is present` | Deliberate missing-Origin handling | Missing rejected; `Sec-Fetch-Site: same-origin` allowed; valid bearer allowed; wrong bearer rejected | Matched expected | PASS |
| `blocks cross-site Sec-Fetch-Site and leaves GET/HEAD untouched` | Fetch metadata + safe methods | `cross-site` DELETE blocked; `GET`/`HEAD` allowed | Matched expected | PASS |

### D. Bounded Rate Limiter

| Test Name | Purpose | Expected | Actual | Status |
|---|---|---|---|---|
| `enforces request limits and returns HTTP 429 with Retry-After` | Limit enforcement & HTTP response | 1st/2nd allowed, 3rd blocked, `tooManyRequests()` returns 429 + `Retry-After: 1` | Matched expected | PASS |
| `cleans up expired entries and bounds bucket map size` | Cleanup & memory cap | Expired entries pruned to 0; 20 keys with `maxBuckets: 5` stay ≤ 5 | Matched expected | PASS |

## 4. Live Database Preservation Check

- `data/zuno.db` size before & after Phase A: `368,640` bytes (unchanged)
- `PRAGMA integrity_check`: `ok`
- Row counts preserved: `users: 1`, `products: 191`

## 5. Live Runtime Verification (Added 2026-12-25)

- Production server (`npm run start`) started cleanly on `http://localhost:3000` in `3.3s` against an isolated copy of `data/zuno.db`.
- Live HTTP/API runtime smoke suite (`verify-api.mjs`): **26/26 passed, 0 failed** — covering health/home, auth lifecycle, protected route `401`s, location/address/search/simulated checkout, inventory deduction (`11 → 9`), cross-user cancel `404`, order cancellation & single inventory restore (`9 → 11`), budget/restock exclusion with preserved `purchase_history`, repeat cancel idempotency, and CSRF/Origin/Fetch-Metadata enforcement.
- Re-verified regressions: `typecheck` (0), `lint` (0), `test` (6/6 files, 33/33 tests, 7.82s).
- Full details: [phase-a-runtime-verification.md](./phase-a-runtime-verification.md).

## 6. Limitations

- True multi-process SQLite writer contention was not simulated (tests ran in a single Node.js process).
- Interactive Chrome browser click-through and browser console inspection were **NOT TESTED** because Chrome remote debugging was not active (`DevToolsActivePort` ENOENT).
