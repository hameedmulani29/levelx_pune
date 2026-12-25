# Zuno UI/UX Redesign — Design System

**Date:** 2026-12-25

## 1. Brand and colour tokens

All tokens remain centralised in `src/app/globals.css` under Tailwind v4 `@theme`.

| Role | Token | Hex |
|---|---|---|
| Primary action, branding, selected nav | `--color-forest` | `#245C3A` |
| Strong headings, premium surfaces | `--color-deep` | `#173D2B` |
| Restrained highlight, selected states | `--color-lime` | `#B7F36B` |
| Soft brand surface | `--color-mint` | `#E9F7DF` |
| App background | `--color-canvas` | `#F7F8F2` |
| Cards, panels, forms | `--color-surface` | `#FFFFFF` |
| Primary text | `--color-ink` | `#17211B` |
| Muted text | `--color-ink-muted` | `#58655B` (contrast-adjusted) |
| Border | `--color-line` | `#E5EBDD` |
| Soft surface | `--color-surface-sunk` | `#EFF3E9` |
| AI-only accent | `--color-lavender` | `#9385F5` (used with `lavender-50/200`, text `lavender-700`) |
| Occasional promo | `--color-coral` | `#FF8066` |
| Occasional highlight | `--color-sun` / yellow | `#F6C95B` |
| Errors / destructive only | `--color-danger` | `#B42318` |

Green remains dominant. Lavender appears only on AI surfaces (assistant, AI chips, budget AI actions). Coral is limited to discount chips and unread markers. Yellow to low-stock / demo / learning badges.

## 2. Typography

- Font: Manrope via `next/font/google`, weights 400–800, variable `--font-manrope`.
- `.text-page-title`: clamp 28px → 36px, weight 800, tight tracking.
- `.text-section-title`: clamp 20px → 24px, weight 700.
- `.text-card-title`: clamp 16px → 18px, weight 700.
- `.text-supporting`: 13px muted.
- Body copy in pages: 14–15px. Buttons: 13–15px bold. Numbers use `tabular-nums`.

## 3. Shape, spacing and elevation

- Controls (`Button` md/lg, `Input`, `Select`): 48px / 50px height; radius 12px (`rounded-xl`).
- Standard cards: 16px (`rounded-2xl`).
- Large panels and hero cards: 24px (`rounded-panel`, `--radius-panel`).
- Small labels/tags: 6–8px (`rounded-md`, `rounded-lg`) to avoid pill overload.
- Spacing follows a 4px scale; sections use 16–24px internal padding, 24–40px gaps.
- Elevation is border-first: `--shadow-card` default, `--shadow-card-hover` on hover, `--shadow-floating` for menus/drawers.

## 4. Icon system

- New shared file: `src/components/icons.tsx`.
- One Lucide-style set: 24px viewBox, 2px stroke, round caps/joins, `currentColor`, `aria-hidden`.
- Exports: `Icon`, `IconName`, `goalIconName(goalId)`, `categoryIconName(name)`.
- Goal icons: dumbbell, salad, wallet, backpack, leaf, nut, sparkles, zap, target.
- Category icons: milk, carrot, wheat, droplet, cookie, cup, bottle, package, spray (derived from category names).
- Interface controls, empty states, navigation and badges now use these icons. Emoji remain only inside product data and the product-accurate `ProductVisual` fallback, which is covered by tests.

## 5. Shared components (`src/components/ui.tsx`, `ui-client.tsx`)

- `Button`: primary, secondary, outline, ghost, destructive, ai, icon; sizes sm/md/lg; loading and disabled states.
- `Input`, `Textarea`, `Select`, `Field`, `Checkbox`, `Radio`.
- `Card`, `SectionCard`, `Divider`, `Skeleton` (now shimmer).
- `Badge` tones: neutral, brand, lime, coral, sun, ai, success, warning, danger, info.
- `Notice`, `OrderStatusPill`.
- `EmptyState`: now icon-based (`icon?: IconName`, default `package`); removed emoji prop.
- `Modal`, `ConfirmDialog`, `Toggle`, `PasswordInput`, `Tooltip` (close buttons use the shared X icon).
- `ProductVisual`: verified local photo → product-accurate fallback icon.
- `Sheet`, `CartDrawer`, `Header`, `MobileNav`, `Footer`.

## 6. Motion

- 150–200ms transitions with `--ease-standard`; hover lift 2px on cards (`hover:-translate-y-0.5`).
- Press feedback `active:scale-[0.98]` / `active:scale-95`.
- Sheet slide-in, modal fade+scale, toast slide+fade, skeleton shimmer.
- `prefers-reduced-motion: reduce` disables animations and smooth scrolling.

## 7. Responsive foundations

- Container: `max-w-7xl`, 16px gutters; primary page padding bottom accounts for the mobile nav.
- Desktop header: Home, Shop, My Budget, Restock, Orders, AI Assistant, notifications, Profile, cart.
- Tablet: horizontal nav strip between 768px and 1279px.
- Mobile: bottom nav (Home, Shop, AI, Budget, Profile), restock link in the compact location bar.
- No forced desktop layouts on mobile; grids collapse to 2 columns for products and 1 for panels.
