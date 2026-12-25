# Phase D2 — Remaining Risks & Known Limitations

**Date:** 2026-12-25

## Known Limitations

1. **No category filter on `/account/hidden-products`:**
   - Displays all active feedback entries ordered by most recently updated (capped at 100 by default). Filtering by `excluded` vs `deprioritized` can be added later if lists grow long.
2. **Variant display only populated when `variant_id` was saved:**
   - Feedback submitted through the AI assistant tool (`submit_recommendation_feedback`) omits `variantId` and displays product name + brand cleanly without pack size.
3. **Unauthenticated access shows sign-in EmptyState rather than HTTP 302 redirect:**
   - Matches existing Zuno convention used by `/account`, `/budget`, `/restock`, `/assistant`, and `/notifications`.
