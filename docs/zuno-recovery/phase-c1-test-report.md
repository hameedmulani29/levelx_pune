# Phase C1 — Test & Verification Report

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)

## 1. Automated Verification Summary

| Check | Command | Exit Code | Result |
|---|---|---|---|
| TypeScript Typecheck | `npm run typecheck` (`tsc --noEmit`) | `0` | **PASS** — 0 errors |
| ESLint | `npm run lint` (`eslint`) | `0` | **PASS** — 0 errors, 0 warnings |
| Unit & Integration Tests | `npm test` (`vitest run`) | `0` | **PASS** — 8/8 test files, **51/51 tests passed** |
| Production Build | `npm run build` (`next build`) | `0` | **PASS** — compiled cleanly, 37/37 routes generated (including `/api/recommendations` and `/`) |
| Live HTTP Smoke Tests | `node -e` against `npx next start -p 3000` | `0` | **PASS** — all 5 probes returned expected status & payloads |
| Responsive Browser Check | `browser` subagent (Chrome DevTools) | N/A | **NOT RUN (blocked)** — Chrome remote debugging not enabled on host (`DevToolsActivePort` missing) |

## 2. Vitest Breakdown

All tests ran against isolated in-memory SQLite databases (`setTestDatabase(new Database(":memory:"))`); `data/zuno.db` was never modified by tests.

```
 ✓ src/lib/orderSim.test.ts (3 tests) 6ms
 ✓ src/lib/pricing.test.ts (8 tests) 26ms
 ✓ src/lib/phase-b.test.ts (4 tests) 213ms
 ✓ src/lib/zuno.test.ts (4 tests) 577ms
 ✓ src/lib/ai/graph.test.ts (1 test) 69ms
 ✓ src/lib/ai/recipe.test.ts (3 tests) 10ms
 ✓ src/lib/phase-a.test.ts (14 tests) 909ms
 ✓ src/lib/recommendations/recommendations.test.ts (14 tests) 1013ms

 Test Files  8 passed (8)
      Tests  51 passed (51)
```

### Phase C1 Test Coverage (`src/lib/recommendations/recommendations.test.ts`)

1. Goal-based relevance (`build_muscle` goal boosts matching items with grounded explanation).
2. `preferredCategories` influence (both exact catalog names and legacy alias mapping).
3. Budget compatibility & exhausted-budget honest handling.
4. Purchase-history influence & `you_may_want_again` population.
5. Cancelled-order exclusion (excluded from signals, sections, and `getRecentlyPurchasedCards`).
6. Unavailable (out-of-stock) product exclusion.
7. Missing location (`409 needs_location` from `/api/recommendations`).
8. Empty user preferences fallback (non-empty discovery results, `personalized: false`).
9. New-user onboarding fallback (zero purchase history).
10. Category diversity (max 2 per top-level category in main rail) & zero duplicate products across homepage sections.
11. Explanation correctness (every item grounded in actual matched signals; score in `[0, 1]`).
12. Deterministic ranking stability across identical runs.
13. Authentication/isolation protection (client-supplied `?userId=` ignored; invalid query returns `400`).
14. Invalid/incomplete product filtering (zero price, zero stock, empty name excluded).

## 3. Live HTTP Smoke Test Results (`npx next start -p 3000`)

- `GET /api/health` → `200` (`{"ai":{"enabled":false,"mode":"deterministic_fallback"},"database":{}}`)
- `GET /api/recommendations` (no cookie) → `409` (`{"error":"needs_location"}`)
- `GET /api/recommendations?limit=-1` → `400` (`{"error":"invalid_query","issues":["Too small: expected number to be >=1"]}`)
- `GET /api/recommendations` (with `tz_loc` Gachibowli cookie) → `200`
  - `storeId: 1`, `personalized: false`
  - `recommended_for_you`: 10 items (e.g. badge `"20% off"`, explanation `"In stock near you at 20% off MRP (₹12)."`)
  - `within_budget`: 10 items (e.g. badge `"19% off"`, explanation `"In stock near you at 19% off MRP (₹61)."`)
- `GET /` (with `tz_loc` Gachibowli cookie) → `200`
  - `hasPopularPicks: true`, `hasBudgetSection: true`, `hasRepeatPrompt: true`, `hasExplanationText: true`, `hasErrorBoundary: false`

## 4. Note on Initial Test Run & Sandbox Build

- On the first Vitest run, test #13 failed because the test used `"zuno_loc"` instead of the actual cookie constant `LOCATION_COOKIE` (`"tz_loc"`). Fixed to import `LOCATION_COOKIE` from `src/lib/config.ts`; re-run passed 51/51.
- Inside the offline sandbox, `next build` failed to fetch Manrope from `fonts.googleapis.com` (`ENOTFOUND`). Re-running `npm run build` with network access succeeded cleanly (`exit 0`, 37/37 routes).
- Interactive Chrome DevTools verification at `390×844`, `768×1024`, `1024×768`, `1280×800`, and `1440×900` could not be executed because Chrome remote debugging (`DevToolsActivePort`) was not active on this machine. Enable remote debugging in Chrome (`chrome://inspect/#remote-debugging`) to run the visual viewport sweep.
