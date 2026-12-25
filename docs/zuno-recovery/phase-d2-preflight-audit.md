# Phase D2 — Preflight Audit: Hidden Recommendations Management

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (Phases A, B, C1, C2, C3.1–C3.5.1, and D1 preserved intact)

## 1. Existing Contracts Inspected

| Layer | File | Existing Contract |
|---|---|---|
| Table | `src/lib/db/schema.ts` (`recommendation_feedback`) | `id`, `user_id`, `product_id`, `variant_id`, `feedback_type`, `reason`, `active`, `created_at`, `updated_at`, unique partial index on `(user_id, product_id) WHERE active = 1`. |
| Repository | `src/lib/recommendations/feedback.ts` | `upsertFeedback()`, `undoFeedback()`, `listUserFeedback()`, `getActiveFeedbackMap()`, `findAlternativesForProduct()`. |
| API | `src/app/api/recommendations/feedback/route.ts` | `GET` (list active feedback), `POST` (upsert), `DELETE ?productId=<id>` (undo one). All authenticated via `currentUser()`, Zod-validated, rate-limited, CSRF-protected via `middleware.ts`. |
| Visual | `src/components/product-visual.tsx` | `<ProductVisual name emoji size="sm" />` (Phase D1). |
| Confirm dialog | `src/components/ui-client.tsx` | `<ConfirmDialog />` (reused for Restore All). |
| Account nav | `src/app/account/page.tsx` | Quick navigation cards grid (`Goals`, `AI Assistant`, `My Budget`, `Restock Reminders`, `My Orders`, `Checkout`). |

## 2. Gaps Identified

1. `listUserFeedback()` did not join `products`/`variants`, so the API did not return `productName`, `brand`, `unit`, `emoji`, or `effect` (`"excluded"` vs `"deprioritized"`).
2. No dedicated `/account/hidden-products` UI existed to inspect or restore rejected products after leaving the homepage card.
3. No safe authenticated `Restore All` action existed (`DELETE /api/recommendations/feedback?all=1`).

## 3. Minimal Safe Plan

1. Enrich `listUserFeedback()` via single LEFT JOIN to `products` & `variants` (zero N+1, handles deleted products gracefully) and add `effect: "excluded" | "deprioritized"`.
2. Add `restoreAllFeedback(userId)` setting `active = 0` while preserving history.
3. Support `DELETE /api/recommendations/feedback?all=1` alongside existing `?productId=<id>`.
4. Update `FEEDBACK_LABELS.already_purchased` to `"Already purchased"` to match exact copy spec.
5. Create `src/app/account/hidden-products/page.tsx` and add link card in `src/app/account/page.tsx`.
6. Add tests in `src/lib/recommendations/hidden-products.test.ts`, run all checks, and execute live headless Chrome QA across all 5 viewports.
