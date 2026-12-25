# Local Verified Product Photography Directory

Place verified, licensed, optimized WebP or AVIF product photographs here using descriptive lowercase slugs (e.g., `amul-toned-milk-500ml.webp`).

## Rules
1. Only add imagery that accurately matches the actual product, brand, packaging, and pack size.
2. Never add random stock photos, unstable external hotlinks, or AI-generated packaging pretending to be a real brand.
3. After adding an image file, register it in `src/lib/product-visuals.ts` under `VERIFIED_PRODUCT_IMAGES`.
4. Products without an entry automatically render an accurate icon fallback via `ProductVisual`.
