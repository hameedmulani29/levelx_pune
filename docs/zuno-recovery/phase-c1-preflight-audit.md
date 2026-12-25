# Phase C1 — Preflight Audit: Personalized Recommendation Engine

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (with pre-existing uncommitted Phase A/B work preserved intact)

## 1. Repository & Safety Check

- Inspected `git status`: existing modified and untracked files from prior phases are intact and will not be discarded or overwritten.
- Database engine: SQLite via `better-sqlite3` + Drizzle ORM (`data/zuno.db`, WAL mode) with SQLite FTS5 for search.
- Total catalog (from `scripts/catalog-data.ts`): **14 top-level categories**, **35 subcategories**, **191 products**.
- No database schema migrations are required for Phase C1 — all needed tables and columns already exist.
- Tests use an isolated in-memory SQLite database (`setTestDatabase(new Database(":memory:"))`) so `data/zuno.db` is never mutated by tests.

## 2. Existing Personalization Data & Actual State

| Data Source | Storage | Populated? | Previously Used in Recommendations? |
|---|---|---|---|
| User goals (`goalId`, `customLabel`) | `user_goals` | Yes (via onboarding / `/api/goals`) | Partially (keyword match only in `recommendForGoals`) |
| `diet` (`none` / `veg` / `vegan` / `non_veg`) | `user_preferences.diet` | Yes | Yes (keyword exclusion via `matchesDiet`) |
| `allergies` (`string[]`) | `user_preferences.allergies` | Yes | Yes (substring exclusion via `matchesDiet`) |
| `preferredCategories` (`string[]`) | `user_preferences.preferred_categories` | Yes (via onboarding) | **NO — completely ignored** |
| `shoppingFrequency` | `user_preferences.shopping_frequency` | Yes | No |
| Budget (`period`, `amount`, `savingsTarget`, `categoryBudgets`) | `budgets` | Yes (via onboarding / `/budget`) | **NO — completely ignored** |
| Purchase history | `purchase_history` joined with `orders` | Yes (atomic insert in `payAndPlaceOrder`) | **Partially, with bug** (not joined with `orders` to exclude cancelled orders in `getRecentlyPurchasedCards`) |
| Inventory & pricing | `inventory` + `variants` + `products` + `categories` | Yes (live store stock/price/MRP) | Yes (`stock > 0` in `recommendForGoals`, but not in `getRecentlyPurchasedCards` fallback) |
| Delivery location / store | `zuno_loc` cookie | Yes (via location picker / onboarding) | Yes (`loc.storeId`) |

## 3. Critical Gaps & Defects Found

1. **`preferredCategories` ignored:** Stored in `user_preferences.preferred_categories` during onboarding and `/api/goals`, but never consumed by `recommendForGoals` or any homepage rail.
2. **Cancelled orders leak into recent purchases:** `getRecentlyPurchasedCards()` in `src/lib/goals.ts` queries `purchase_history` without joining `orders` and filtering `status != 'cancelled'`. Cancelled orders are preserved for audit (per Phase A), so queries must explicitly exclude them.
3. **Budget completely unused in recommendations:** Neither configured budget amount nor remaining budget influences recommendation ranking or the "Within Your Budget" rail (which hardcoded `maxPrice = 99`).
4. **No purchase-history signal in ranking:** Repeat products and frequently purchased categories do not influence scoring.
5. **No category diversity:** High-scoring products from a single category could dominate the entire rail.
6. **Stale/mismatched category names in `goals-config.ts`, `onboarding/page.tsx`, and `src/app/page.tsx`:**
   - References `"Breakfast & Instant Food"` (actual: `"Tea, Coffee & Breakfast"` and `"Instant & Frozen Food"`).
   - References `"Dry Fruits & Cereals"` (does not exist in catalog).
   - References `"Tea, Coffee & Health Drinks"` (actual: `"Tea, Coffee & Breakfast"`).
   - References `"Cleaning Essentials"`, `"Household Essentials"`, `"Beauty & Cosmetics"`, `"Bath & Body"` (actual: `"Cleaning & Household"`, `"Personal Care"`).
   - Because of this, category-name matching silently failed for those selections.
7. **Duplicate products across homepage sections:** `Picked for your goals`, `Good choices. Better prices.`, `Easy ideas for your day`, and `Your recent picks` were fetched independently with no deduplication.
8. **Weak/generic explanations:** Only matched goal label + discount was shown (`Matches "Build muscle"`). No explanations for preferred categories, budget fit, or purchase history.
9. **No dedicated recommendation API endpoint:** Homepage queried `goals.ts` directly, with no typed `/api/recommendations` contract for client refresh or API consumers.

## 4. Actual Catalog Top-Level Categories

```
Dairy, Bread & Eggs
Fruits & Vegetables
Atta, Rice & Dal
Oil, Masala & Sauces
Snacks & Munchies
Cold Drinks & Juices
Tea, Coffee & Breakfast
Instant & Frozen Food
Meat, Fish & Eggs
Baby Care
Personal Care
Cleaning & Household
Pet Care
Stationery & Electronics
```

## 5. Implementation Strategy (Smallest Safe Plan)

1. **Create `src/lib/recommendations/`** (server-only, deterministic, explainable, zero new dependencies, zero schema changes):
   - `config.ts`: Centralized scoring weights, diversity caps, budget thresholds, category alias normalization (so both legacy saved `preferredCategories` strings like `"Breakfast & Instant Food"` and exact catalog names match cleanly).
   - `scoring.ts`: Pure, unit-testable scoring, normalization, diversity reranking, and evidence-based explanation builders.
   - `index.ts`: Server-side orchestrator (`getPersonalizedRecommendations`, `buildRecommendationSections`, `getUserPurchaseSignals`) loading real SQLite data (profile, budget, non-cancelled purchase history, live store inventory/pricing).
2. **Fix `src/lib/goals.ts`:**
   - Exclude cancelled orders (`ne(schema.orders.status, "cancelled")`) and out-of-stock items in `getRecentlyPurchasedCards`.
   - Delegate `recommendForGoals` to the new engine so all callers benefit consistently (or keep compatible return shape).
3. **Align category names in `src/lib/goals-config.ts` and `src/app/onboarding/page.tsx`** with the actual 14 catalog categories while preserving alias mapping in `recommendations/config.ts` for any existing user rows.
4. **Add `GET /api/recommendations`:**
   - Authenticated (returns personalized recommendations when signed in, or clearly marked `personalized: false` fallback only if needed; requires location cookie -> `409 needs_location`).
   - Validates query parameters with Zod (`limit`, `maxPrice`, `section`).
   - Never trusts client-supplied `userId`.
   - Returns typed JSON with `sections`, `items`, `meta`, and zero private user data leakage.
5. **Integrate into `src/app/page.tsx`:**
   - Replace independent, overlapping rails with deduplicated personalized sections from `buildRecommendationSections`:
     - **Recommended for You** (when personalized signals exist) / **Picked for You** (guest/no-pref fallback)
     - **Based on Your Goals** (only when user has goals and distinct matches exist)
     - **Within Your Budget** (computed from real budget remaining / price ceiling)
     - **You May Want Again** (only when valid non-cancelled purchase history has in-stock items)
   - Show concise, evidence-based explanation badge/caption on each recommended card using `ProductTile` (optional `reason` prop, reusing existing card component).
   - Preserve existing loading/empty states, location gate, landing page, AI promo, category grid, restock section, and cart/checkout flows.
6. **Tests (`src/lib/recommendations/recommendations.test.ts`):**
   - Full coverage of all 14 required test scenarios against isolated in-memory SQLite DB.
   - Integration test of route validation/auth behavior and Phase A/B regressions.

## 6. Risks & Mitigations

- **Existing saved `preferredCategories` with legacy names:** Handled via explicit alias map in `recommendations/config.ts`.
- **Budget edge cases (`remaining <= 0` or unconfigured budget):** When remaining budget is exhausted or very low, rank lowest-priced valid options fairly and explain honestly (never claim an expensive item is affordable).
- **Empty/unavailable inventory:** Strictly filter `stock > 0 && price > 0 && Number.isFinite(price)` before scoring.
- **Preserving Phase A security:** Reuse `currentUser()`, `getLocation()`, `ok()`/`fail()`, Zod validation, and existing rate limiting. No changes to auth, checkout, inventory guards, or CSRF middleware.

## 7. Files Expected to Change

- New: `src/lib/recommendations/config.ts`
- New: `src/lib/recommendations/scoring.ts`
- New: `src/lib/recommendations/index.ts`
- New: `src/lib/recommendations/recommendations.test.ts`
- New: `src/app/api/recommendations/route.ts`
- Modified: `src/lib/goals.ts`
- Modified: `src/lib/goals-config.ts`
- Modified: `src/app/onboarding/page.tsx`
- Modified: `src/components/product.tsx`
- Modified: `src/app/page.tsx`
- Docs: `docs/zuno-recovery/phase-c1-*.md`
