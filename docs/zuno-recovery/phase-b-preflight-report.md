# Zuno — Phase B Preflight Report

**Date:** 2026-12-25  
**Repository:** `d:\LevelX-PUNE\tezlt-rea-blinkit`  
**Phase A Baseline:** Implemented & runtime-verified (`typecheck` 0, `lint` 0, 33/33 Vitest, `next build` 0, 26/26 live HTTP/API probes).

## 1. Current Implementation & Confirmed Problems

| # | Area | Current Files | Confirmed Problem |
|---|---|---|---|
| 1 | Duplicate guest navigation | `src/app/layout.tsx`, `src/components/landing-page.tsx` | `RootLayout` always mounts `<Header />`, `<Footer />`, and `<MobileNav />`, while `LandingPage` renders its own `<nav aria-label="Landing page sections">` with logo, links, Login, and Get Started — producing duplicate navigation on guest `/` and `/welcome`. |
| 2 | Tablet responsive nav dead zone | `src/components/header.tsx`, `src/components/mobile-nav.tsx` | `DESKTOP_NAV` uses `hidden xl:flex` (≥1280px) and `MobileNav` uses `md:hidden` (<768px), leaving 768px–1279px viewports without primary navigation links. |
| 3 | Onboarding missing location | `src/app/onboarding/page.tsx`, `src/app/page.tsx` | 5-step wizard collects goals, preferences, budget, and shopping frequency, then redirects to `/` without setting location — causing new users to immediately hit `<LocationGate />`. |
| 4 | Empty `/s` search page | `src/app/s/page.tsx` | Navigating to `/s` with no `?q=` displays only a static `<EmptyState>` prompt despite Shop linking there. |
| 5 | Restock zero-price cart bug | `src/app/restock/page.tsx` | `addItem(r)` inserts `{ price: 0 }` directly into the client cart, temporarily corrupting the header subtotal until cart drawer re-prices it. |
| 6 | Hidden order support fallback | `src/app/orders/[id]/page.tsx` | Button is gated behind `{aiEnabled && (...)}` even though `POST /api/ai/support` provides a deterministic fallback when no API key is configured. |
| 7 | `AiPromo` palette & contrast | `src/components/blocks.tsx`, `src/components/landing-page.tsx` | `AiPromo` uses green (`brand-*`) instead of AI lavender (`#9385F5`); `LandingPage` uses white text on `bg-lavender` (`#9385F5`), which fails WCAG AA contrast (~3.15:1) for normal text. |
| 8 | Sheet & SearchBox keyboard a11y | `src/components/sheet.tsx`, `src/components/header.tsx` | `Sheet` has `Escape` handling and scroll lock but no focus trap or focus restoration. `SearchBox` has ARIA combobox attributes but lacks `ArrowDown`, `ArrowUp`, `Enter` selection, and `aria-activedescendant`. |

## 2. Existing Dependencies & APIs Reused

- Location resolution: `POST /api/location` via `useApp().setLocation()`, `PRESET_LOCATIONS`, `GET /api/addresses`.
- Discovery hub data: `homeLayout()` (`src/lib/layouts.ts`), `getAffordablePicks()` (`src/lib/goals.ts`), `GOAL_DEFINITIONS` (`src/lib/goals-config.ts`), `getLocation()` (`src/lib/catalog.ts`).
- Authoritative pricing: `POST /api/cart/price` (server-side SQLite store pricing).
- Order support fallback: `POST /api/ai/support` (existing auth + ownership checks preserved).

## 3. Planned Files to Create / Modify

**Create:**
- `src/components/app-shell.tsx` — Separates guest landing shell from storefront shell while keeping drawers/pickers/assistant mounted.
- `src/app/api/discover/route.ts` — Read-only discovery endpoint returning real store categories, affordable picks, and featured rails.
- `src/lib/phase-b.test.ts` — Phase B tests for contrast helper / security-preserved discovery / onboarding & cart pricing logic.

**Modify:**
- `src/app/layout.tsx`
- `src/components/header.tsx`
- `src/app/onboarding/page.tsx`
- `src/app/s/page.tsx`
- `src/app/restock/page.tsx`
- `src/app/orders/[id]/page.tsx`
- `src/components/blocks.tsx`
- `src/components/landing-page.tsx`
- `src/components/sheet.tsx`

## 4. Regression Risks & Safeguards

- Do not touch `src/lib/orders.ts`, `src/lib/budget.ts`, `src/lib/replenishment.ts`, `src/lib/rate-limit.ts`, `src/lib/security.ts`, or `src/middleware.ts` — all Phase A fixes remain intact.
- Do not modify `data/zuno.db`. Use isolated `:memory:` SQLite for tests.
- Keep `preferredCategories` intact during onboarding (never overwrite with empty defaults).
- Do not alter checkout server-side pricing logic.
