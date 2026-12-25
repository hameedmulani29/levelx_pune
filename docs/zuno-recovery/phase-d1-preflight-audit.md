# Phase D1 — Preflight Audit: Catalog Quality & Product Visual Upgrade

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (existing Phase A, B, C1, C2, C3.1–C3.5 changes preserved intact)

## 1. Seeded Catalog Inventory

Audited directly from `scripts/catalog-data.ts`:

| Metric | Count |
|---|---|
| Top-level categories | **14** |
| Subcategories | **35** |
| Products | **191** |
| Variants (pack sizes) | **208** |
| Brands | **36** (fictional/demo brands) |
| Products with missing search tags | **0** |
| Products with verified local photo assets | **0 / 191** |
| Products using emoji placeholders | **191 / 191** |

`public/` currently contains only:
- `public/zuno-logo.png` (66,683 bytes)
- `public/zuno-mark.png` (35,125 bytes)

No `public/products/` directory exists yet.

## 2. Visual Accuracy Defects Discovered

Because `scripts/seed-core.ts` assigned the **subcategory emoji** to every product inside that subcategory, numerous products displayed **mismatched emojis** (verified visually in Phase C3.5 Chrome screenshot `home-1440x900.png`):

- **Tomato** → displayed 🥕 (carrot) instead of 🍅
- **Onion** → displayed 🥕 (carrot) instead of 🧅
- **Roasted Peanuts** → displayed 🥔 (potato) instead of 🥜
- **Paneer Butter Masala Mix** → displayed 🌶 (chili) instead of 🍛
- Fruits, breads, eggs, dairy, pulses, spices, snacks, beverages, personal care, and household items similarly shared generic subcategory emojis.

## 3. Components Displaying Product Imagery

1. `src/components/product.tsx` (`ProductTile`, `ProductRail`, `ProductGrid`) — homepage, `/s`, `/cn/[slug]/[subId]`, related rail.
2. `src/app/p/[id]/page.tsx` — Product Detail Page.
3. `src/components/chat.tsx` (`ChatProductCard`) — AI Assistant & persistent conversation cards.
4. `src/components/cart-drawer.tsx`, `src/app/restock/page.tsx`, `src/app/orders/` — compact line-item thumbnails.

## 4. Honest Photography & Asset Strategy

Because all 36 brands in the seeded catalog are fictional demo brands, **official manufacturer/retailer packaging photography does not exist** for them. Per Phase D1 rules:
- We will **not** use random stock photos.
- We will **not** hotlink unstable third-party URLs.
- We will **not** generate deceptive brand packaging images.
- We will **not** fabricate ratings, reviews, nutrition facts, or ingredient claims.

**Implementation plan:**
1. Create `src/lib/product-visuals.ts` with:
   - `VERIFIED_PRODUCT_IMAGES` registry for future verified local WebP/AVIF files placed in `public/products/` (honestly tracked at **0 / 191 verified** today).
   - `resolveProductEmoji(name, fallbackEmoji)` giving every distinct product type an accurate icon (fixing Tomato, Onion, Peanuts, Paneer Mix, Apple, Banana, Bread, Eggs, Cheese, Butter, Tea, Coffee, Rice, Oil, Soap, Shampoo, etc.).
   - `getCategorySurfaceTone(name, categoryId)` providing cohesive Zuno-aligned tinted backgrounds.
2. Create reusable `src/components/product-visual.tsx` (`<ProductVisual />`) supporting:
   - Real local `<img>` rendering when a verified asset exists (with `loading="lazy"`, `decoding="async"`, `fetchPriority="high"` when `priority`, stable `aspect-square`, `object-contain`, and graceful `onError` fallback).
   - Deliberate, polished Zuno placeholder frame with accurate product-specific icon when no verified photo exists.
3. Upgrade `ProductTile`, `src/app/p/[id]/page.tsx`, and `ChatProductCard` to use `<ProductVisual />`.
4. Create `public/products/README.md` documenting exact asset naming and verification requirements for adding licensed real photography later.
5. Add unit tests (`src/lib/product-visuals.test.ts`).
