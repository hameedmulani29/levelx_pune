# Design System

All design tokens live centrally in `src/app/globals.css` (`@theme`). Avoid scattered raw Tailwind palette classes (`red-*`, `amber-*`, `zinc-*`, etc.) in `src/app` and `src/components`.

## Brand Palette
- **Primary (Forest Pine):** `#0D6E4E` (`--color-brand`), hover `#09583E`, deep text `#084732`, soft `#ECF7F2`, tint `#D1EDE0`, border `#A5D9C2`.
- **Secondary (Slate Ink):** `#1C2420` (`--color-secondary`), hover `#2E3833`.
- **Accent (Warm Terracotta):** `#C85A17` (`--color-accent`), soft `#FFF5EE`, border `#F5D2B8`.
- **Neutrals:** canvas `#F6F7F5`, surface `#FFFFFF`, sunk `#EEF0ED`, border `#E2E6E1`, strong border `#CBD1CA`.
- **Text Hierarchy:** ink `#141A17`, secondary `#3F4A44`, muted `#5F6B64`.
- **Semantic Feedback:**
  - Success: `#0D6E4E` / `#ECF7F2` / `#A5D9C2`
  - Warning: `#9A5B06` / `#FEF6E6` / `#F3D59B` (solid `#B76E08`)
  - Danger: `#B42318` / `#FEF2F2` / `#F4C5C1` (hover `#911C13`)
  - Info: `#175CD3` / `#EFF5FF` / `#C2D8FA`

## Typography, Radii & Elevation
- **Font:** `Inter` via `next/font/google` with `tabular-nums` on prices, counts, and timestamps.
- **Radii:** `--radius-control` (`0.75rem`), `--radius-card` (`1rem`), `--radius-panel` (`1.5rem`).
- **Shadows:** `--shadow-card`, `--shadow-card-hover`, `--shadow-floating`, `--shadow-sheet`.
- **Motion:** Restrained drawer/fade animations respecting `@media (prefers-reduced-motion: reduce)`.

## Shared Primitives (`src/components/ui.tsx`)
- `BrandMark` — monogram + wordmark driven by `APP_NAME`.
- `Notice` — accessible alert/status banners (`info`, `success`, `warning`, `danger`).
- `OrderStatusPill` — consistent order state badges across `/orders` and `/orders/[id]`.
- `EmptyState` — consistent empty/error/sign-in prompts.

## Accessibility & Responsiveness
- Skip-to-content link, `#main-content` landmark, WAI-ARIA `combobox` search with `Escape`, `<fieldset>`/`<legend>` on checkout radios, `role="progressbar"` on tracking & budgets, `aria-current="page"` on active subcategories, and `aria-live="polite"` on AI chat.
- Touch targets sized ≥ `36–44px`; grids scale smoothly (`2 → 3 → 4 → 5 → 6`).
