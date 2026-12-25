# Zuno — Phase B Implementation Report

**Date:** 2026-12-25  
**Scope:** Core UX Recovery & User Journey Completion (all 8 Phase B objectives)

## 1. Summary of Changes

All Phase A backend, security, rate limiting, and atomic transaction fixes were preserved untouched.

### Objective 1 — Remove Duplicate Guest Navigation
- **Created:** `src/components/app-shell.tsx`
- **Modified:** `src/app/layout.tsx`
- Separates guest marketing views (`pathname === "/welcome"` or `pathname === "/"` when `!userEmail && !location?.storeId`) from the storefront shell.
- Omits storefront `<Header />`, `<Footer />`, and `<MobileNav />` on guest landing views so `LandingPage` renders exactly one navigation bar and concise footer.
- Keeps `<CartDrawer />`, `<LocationPicker />`, and `<ShoppingAssistant />` mounted globally so shared state and triggers work across all routes.

### Objective 2 — Fix Responsive Tablet Navigation (768px–1279px)
- **Modified:** `src/components/header.tsx`
- Added a compact horizontal tablet navigation strip (`hidden md:flex xl:hidden`) inside `<header>` containing all 5 primary navigation links (`Home`, `Shop`, `Budget`, `Restock`, `Orders`) with `aria-current="page"` active states.
- Preserves mobile bottom nav (`<768px`) and single-row desktop nav (`>=1280px`).

### Objective 3 & 4 — Signup → Onboarding → Location → Homepage Journey
- **Modified:** `src/app/onboarding/page.tsx`
- Expanded the wizard from 5 to 6 steps (`Goals`, `Preferences`, `Budget`, `Shopping`, `Location`, `Welcome`).
- Added Step 5 (`Location`) reusing `PRESET_LOCATIONS`, geolocation, saved addresses (`GET /api/addresses`), and `useApp().setLocation()` (`POST /api/location`).
- Clearly displays selected location + ETA, handles errors inline without losing progress, allows skipping to avoid redirect loops, and shows location in the Step 6 review summary.
- Preserves `preferredCategories` verbatim without altering the recommendation engine.

### Objective 5 — Turn Empty Search (`/s`) into a Product Discovery Hub
- **Created:** `src/app/api/discover/route.ts`
- **Modified:** `src/app/s/page.tsx`
- Added read-only `GET /api/discover` returning real SQLite-backed categories, affordable picks (`<= ₹99`), and featured store rails via existing `homeLayout()` and `getAffordablePicks()`.
- When `/s` has no query (`!q`), displays goal-oriented quick links, browseable category grid, budget-friendly picks rail, and featured store rails.
- Preserves full existing search, sorting, filtering, loading, empty, and error states when `?q=` is present.

### Objective 6 — Fix Restock Add-to-Basket Pricing
- **Modified:** `src/app/restock/page.tsx`
- Replaced the zero-price `cart.setQty({ ..., price: 0 })` insertion with an async `POST /api/cart/price` lookup using the selected store.
- Shows per-item loading state (`Checking…`), validates `unitPrice > 0`, prompts location selection on `409 needs_location`, rejects unavailable items with an error toast, and never inserts a zero-price item.

### Objective 7 — Restore Order Support Fallback & AI Promo Contrast
- **Modified:** `src/app/orders/[id]/page.tsx`
  - Removed the `{aiEnabled && ...}` gate so the support chat button is always accessible to authenticated order owners.
  - Labels the chat intro clearly when running in deterministic status-lookup mode (no live AI key).
- **Modified:** `src/components/blocks.tsx`, `src/components/landing-page.tsx`
  - Updated `AiPromo` from green (`brand-*`) to dedicated AI lavender (`bg-lavender-50`, `border-lavender-200`, `text-lavender-700`, button `bg-lavender text-ink`).
  - Updated `LandingPage` `bg-lavender text-white` instances to `bg-lavender text-ink` (`#17211B` on `#9385F5`) to meet WCAG AA contrast.

### Objective 8 — Accessibility & Keyboard Navigation
- **Modified:** `src/components/sheet.tsx`
  - Saves `document.activeElement` on open and restores focus on close.
  - Moves focus into the sheet panel on open.
  - Traps `Tab` and `Shift+Tab` inside focusable elements within the sheet.
  - Preserves `Escape` dismissal, backdrop click close, and body scroll lock.
- **Modified:** `src/components/header.tsx` (`SearchBox`)
  - Added `ArrowDown` and `ArrowUp` navigation through suggestions, `Enter` selection of the highlighted item, `Escape` dismissal, and `aria-activedescendant` + `aria-selected` combobox/listbox wiring.

## 2. Files Changed

**Created:**
- `src/components/app-shell.tsx`
- `src/app/api/discover/route.ts`
- `src/lib/phase-b.test.ts`
- `docs/zuno-recovery/phase-b-preflight-report.md`
- `docs/zuno-recovery/phase-b-implementation-report.md`
- `docs/zuno-recovery/phase-b-test-report.md`
- `docs/zuno-recovery/phase-b-remaining-risks.md`

**Modified:**
- `src/app/layout.tsx`
- `src/components/header.tsx`
- `src/components/sheet.tsx`
- `src/components/blocks.tsx`
- `src/components/landing-page.tsx`
- `src/app/onboarding/page.tsx`
- `src/app/s/page.tsx`
- `src/app/restock/page.tsx`
- `src/app/orders/[id]/page.tsx`
