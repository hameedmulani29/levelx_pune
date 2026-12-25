# Phase C3.4 — Preflight Audit: Recommendation Feedback Loop

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (Phase A, B, C1, C2, C3.1, C3.2, and C3.3 preserved intact)

## 1. Existing Recommendation Architecture

- **Weights (`src/lib/recommendations/config.ts`):** `goal: 0.30`, `category: 0.22`, `budget: 0.20`, `purchaseHistory: 0.18`, `discount: 0.10`. (Preserved untouched.)
- **Scoring (`src/lib/recommendations/scoring.ts`):** Deterministic, normalized `[0, 1]`, category diversity cap (`maxPerTopCategory = 2`), strict tie-breaking. Already supports `excludeProductIds?: Set<number>`.
- **Orchestrator (`src/lib/recommendations/index.ts`):** `buildUserSignals()`, `getPersonalizedRecommendations()`, `buildRecommendationSections()`.
- **API (`src/app/api/recommendations/route.ts`):** `GET /api/recommendations` with Zod validation, rate limiting, location guard, and server-side `currentUser()`.
- **UI (`src/components/product.tsx` & `src/app/page.tsx`):** `ProductTile` & `ProductRail` render recommendation badges and explanations on `/`.

## 2. Gaps Identified

1. No `recommendation_feedback` table exists in SQLite.
2. Users cannot mark a recommended product as `not_interested`, `irrelevant`, `too_expensive`, `wrong_category`, `dietary_mismatch`, `already_purchased`, or `prefer_alternative`.
3. No reversible undo flow exists.
4. No dedicated alternative-product discovery endpoint exists for a specific rejected product.
5. `scoreAndRankProducts()` has no user-scoped feedback adjustment layer.
6. The AI assistant cannot persist explicit recommendation feedback.

## 3. Minimal Safe Implementation Plan

1. **Additive schema table `recommendation_feedback`** with unique partial index `rec_feedback_active_uidx` on `(user_id, product_id) WHERE active = 1` (preserves history on change/undo).
2. **Feedback service (`src/lib/recommendations/feedback.ts`):** Zod-validated taxonomy, catalog product existence check, upsert/undo/list/map helpers, and `findAlternativesForProduct()` honoring stock, live pricing, diet/allergy rules, and active negative feedback.
3. **Feedback adjustment layer in `src/lib/recommendations/scoring.ts` & `index.ts`:** Configurable penalties preserving all C1 weights intact; dietary/allergy restrictions and `stock > 0` always take priority.
4. **APIs:**
   - `GET`, `POST`, `DELETE /api/recommendations/feedback`
   - `GET /api/recommendations/alternatives?productId=...`
5. **UI:** Compact, non-cluttered feedback trigger (`Not interested` / reason pills / `Find alternative` / `Undo`) integrated on `ProductTile` only when `enableFeedback` is enabled (homepage personalized rails).
6. **AI Assistant:** `submit_recommendation_feedback` tool using `upsertFeedback()` + deterministic handling.
7. **Tests (`src/lib/recommendations/feedback.test.ts`).**
