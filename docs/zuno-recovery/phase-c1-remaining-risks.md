# Phase C1 — Remaining Risks & Known Limitations

**Date:** 2026-12-25

## Known Limitations

1. **Keyword & category matching vs. structured nutritional attributes:**
   - The catalog does not store structured nutrition facts (protein grams, calories, allergens beyond text tags). Goal matching therefore relies on explicit keywords and curated category mappings. Explanations never fabricate nutritional or health benefits.
2. **Cart spend not yet subtracted from live recommendation budget ceiling:**
   - Server-side recommendations currently compute remaining budget from non-cancelled `orders` in the active period. Unchecked-out items stored in client cart state are not yet passed to `/api/recommendations` (passing client cart values could be added in a future phase as an optional hint, validated server-side).
3. **No explicit product "dislike / hide" table:**
   - `excludeProductIds` is supported in the engine API (`scoreAndRankProducts` / `getPersonalizedRecommendations`), and allergy/diet exclusions are enforced. However, there is no persisted user "hide this product" UI or table yet.
4. **Legacy `preferredCategories` rows:**
   - Existing users who completed onboarding before Phase C1 may have legacy category strings (e.g., `"Breakfast & Instant Food"`). This is mitigated via `CATEGORY_ALIASES` in `src/lib/recommendations/config.ts`, so existing profiles work seamlessly without migrating user rows.
5. **Local in-memory rate limiter:**
   - Existing `checkRateLimit()` is per-process in-memory (adequate for single-node SQLite deployment; documented in Phase A).

## Follow-Up Opportunities (Out of Scope for Phase C1)

- Optional `cartTotal` / `excludeIds` query parameters for live budget-aware recommendations while shopping in the cart drawer.
- User feedback loop ("Not interested" / "Show more like this") persisted in SQLite.
- Deeper integration of `getPersonalizedRecommendations()` into the AI shopping assistant's deterministic fallback.
- Real product photography replacing emoji placeholders (product catalog phase).
