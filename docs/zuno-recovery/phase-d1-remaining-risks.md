# Phase D1 — Remaining Risks & Known Limitations

**Date:** 2026-12-25

## Known Limitations

1. **Real product photography still pending (0 / 191 verified photos):**
   - All 36 brands in the seeded demo catalog are fictional (`Fitmoo`, `Dailydew`, `Freshnest`, `Royal Grain`, `Nutjoy`, etc.), so no official manufacturer/retailer packaging photos exist. We intentionally did **not** substitute random stock photos, unstable third-party URLs, or fabricated AI packaging.
   - The `public/products/` convention and `<ProductVisual />` image loader are fully wired and ready whenever licensed WebP/AVIF photography is supplied and registered in `VERIFIED_PRODUCT_IMAGES`.
2. **Search icon differentiation for closely related names:**
   - As seen in `search-d1-1440x900.png`, `Tomato`, `Cherry Tomato`, and `Tomato Ketchup` all match `/\btomato/i` first and share 🍅 (a future refinement can prioritize sauce/ketchup rules before produce words so `Tomato Ketchup` shows 🥫).
3. **No structured nutritional or allergen facts table:**
   - Product detail pages honestly omit nutrition tables, ratings, reviews, and customer counts rather than inventing them.
4. **Controlled public-facing demo readiness:**
   - Ready for a **controlled demo** with clean, accurate icon visuals and explicit *"verified packaging photo pending"* transparency.
   - **Not ready as a retail storefront** until real catalog products and licensed photography replace the fictional demo catalog.
