# Phase C1 — Implementation Report: Personalized Recommendation Engine

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Database:** SQLite (`better-sqlite3` + Drizzle ORM + FTS5) — zero schema changes required.

## 1. Summary of Changes

Phase C1 transforms Zuno's homepage from independent, overlapping product rails into a unified, deterministic, explainable, and deduplicated recommendation system grounded strictly in live SQLite inventory and authenticated user data.

### Key Capabilities Delivered

1. **Multi-signal deterministic scoring engine (`src/lib/recommendations/`)**
   - Uses actual onboarding **goals** (keyword + suggested-category alignment).
   - Actively uses **`preferredCategories`** (previously ignored), including alias normalization for legacy saved labels.
   - Incorporates **budget compatibility** using real configured budget amount, period (`weekly`/`monthly`), and remaining balance after non-cancelled orders.
   - Incorporates **purchase history** (repeat products & familiar categories) while strictly excluding **cancelled orders**.
   - Filters out unavailable (`stock <= 0`), zero/negative-priced, or incomplete product records before scoring.
   - Respects existing **diet and allergy exclusions** (`matchesDiet`).
   - Applies **category diversity reranking** (soft cap of 2 products per top-level category before overflow fill) and **strict tie-breaking** for deterministic stability.
   - Requires **zero external AI services** (works fully without `ANTHROPIC_API_KEY`).

2. **Grounded, human-readable explanations**
   - Every recommended item includes a compact `badge` and a concise, evidence-based `explanation` strictly tied to active signals (goal match, preferred category, repeat purchase count, budget range, or genuine store discount).
   - Never invents nutritional benefits, health claims, dietary suitability, discounts, or probabilities.

3. **Fixed critical pre-existing defects**
   - Fixed `getRecentlyPurchasedCards()` in `src/lib/goals.ts`, which previously leaked **cancelled orders** and out-of-stock products into recent picks.
   - Aligned stale category names in `src/lib/goals-config.ts` and `src/app/onboarding/page.tsx` with the actual 14 catalog top-level categories (`Tea, Coffee & Breakfast`, `Instant & Frozen Food`, `Cleaning & Household`, etc.).
   - Updated `recommendForGoals()` in `src/lib/goals.ts` to also respect `preferredCategories` for consistency across any remaining callers.

4. **Dedicated API endpoint (`GET /api/recommendations`)**
   - Supports `mode=sections` (default) and `mode=list`, optional `limit`, `maxPrice`, and `section` filtering validated with Zod.
   - Uses server-side `currentUser()` identity exclusively; ignores any client-supplied `userId`.
   - Returns `409 needs_location` when no location cookie is set.
   - Rate-limited via existing `checkRateLimit()`.
   - Exposes zero private user data (no email, allergies, or raw order payloads).

5. **Homepage integration (`src/app/page.tsx` + `src/components/product.tsx`)**
   - Replaced overlapping independent rails with deduplicated sections from `buildRecommendationSections()`:
     - **Recommended for you** (or **Popular picks near you** fallback for guests / users without preferences)
     - **You may want again** (only when valid non-cancelled purchase history has in-stock items)
     - **Based on your goals** (only when goals exist and distinct goal-matched items remain)
     - **Within your budget** (or **Good choices. Better prices.** fallback when no budget is configured)
   - Added optional `reason` prop on `ProductTile` and `reasons` map on `ProductRail` to display concise grounded explanations directly on product cards.
   - Preserves existing Zuno design tokens (Fresh Lime, Forest Green, Deep Green, Soft Mint, Warm Background, Manrope), cart pricing, restock reminders, AI promo, category grid, landing page, and location gate.

## 2. Files Changed / Created

### New Files
- `src/lib/recommendations/config.ts` — Centralized weights, limits, category alias map, and budget item price derivation.
- `src/lib/recommendations/scoring.ts` — Pure scoring, normalization, diversity reranking, eligibility validation, and explanation builder.
- `src/lib/recommendations/index.ts` — SQLite-backed orchestrator (`getUserPurchaseSignals`, `loadStoreCandidates`, `buildUserSignals`, `getPersonalizedRecommendations`, `buildRecommendationSections`).
- `src/lib/recommendations/recommendations.test.ts` — 14 unit & integration tests covering all required Phase C1 scenarios.
- `src/app/api/recommendations/route.ts` — Validated, rate-limited recommendation API route.
- `docs/zuno-recovery/phase-c1-preflight-audit.md` — Pre-implementation audit.
- `docs/zuno-recovery/phase-c1-implementation-report.md` — This report.
- `docs/zuno-recovery/phase-c1-test-report.md` — Execution results of checks, tests, build, and browser verification.
- `docs/zuno-recovery/phase-c1-remaining-risks.md` — Open risks and known limitations.

### Modified Files
- `src/lib/goals.ts` — Fixed cancelled-order leak and OOS filtering in `getRecentlyPurchasedCards`; added `preferredCategories` signal in `recommendForGoals`.
- `src/lib/goals-config.ts` — Aligned `suggestedCategories` with actual catalog top-level category names.
- `src/app/onboarding/page.tsx` — Aligned `CATEGORY_CHOICES` with actual catalog top-level category names.
- `src/components/product.tsx` — Added optional `reason` caption on `ProductTile` and `reasons` map on `ProductRail`.
- `src/app/page.tsx` — Integrated `buildRecommendationSections()` with deduplicated, explainable sections.

## 3. Scoring Methodology

Weights are centralized in `src/lib/recommendations/config.ts` and dynamically re-normalized across active signals so every internal score stays in `[0, 1]`:

| Signal | Weight | Computation |
|---|---|---|
| Goal relevance | `0.30` | Keyword hits (`0.55 + min(3, hits) * 0.15`) or suggested category match (`0.40`). |
| Preferred categories | `0.22` | `1.0` if product's top-level or subcategory matches normalized `preferredCategories` (with legacy alias resolution). |
| Budget compatibility | `0.20` | `0.70–1.0` if within derived item target; `0.35–0.70` if within hard ceiling; smooth decay above ceiling. |
| Purchase history | `0.18` | Repeat product (`0.65–1.0` scaled by max count) or familiar top-level category (`0–0.35`). Excludes cancelled orders. |
| Genuine discount | `0.10` | `min(1, discountPct / 25)` when `mrp > price`. |

Tie-breaking is strictly deterministic: `score DESC, price ASC, productId ASC, variantId ASC`.

## 4. Database Changes

None. All existing tables (`users`, `user_goals`, `user_preferences`, `budgets`, `orders`, `purchase_history`, `categories`, `products`, `variants`, `inventory`) are reused without migration.

## 5. Security & Data Integrity Preserved

- No changes to authentication, session cookies, CSRF/origin middleware, checkout transactions, inventory stock guards, or cancellation inventory restoration.
- `/api/recommendations` strictly derives user identity from server-side `currentUser()`.
- Cancelled orders remain preserved in `purchase_history` for audit while explicitly excluded from recommendation signals and recent picks.
