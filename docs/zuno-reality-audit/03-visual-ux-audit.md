# Zuno — Visual & UX Audit

> **Transparency Note:** Live browser rendering could **not** be inspected because Chrome remote debugging (`DevToolsActivePort`) was unavailable (`ENOENT`). Every finding below is grounded in static inspection of `src/app/globals.css`, `src/app/layout.tsx`, `src/components/*.tsx`, and `src/app/**/page.tsx`. Actual rendered pixel alignment, font rendering, and real-device scrolling remain **Not tested**.

---

## 1. Design System & Token Consistency

- **Actual tokens (`src/app/globals.css`):**
  - Font: `Manrope` (`next/font/google`, weights 400–800) loaded via `src/app/layout.tsx`.
  - Brand: Forest Green `#245C3A`, Deep Green `#173D2B`, Fresh Lime `#B7F36B`, Soft Mint `#E9F7DF`.
  - Canvas: Warm off-white `#F7F8F2`, Surface `#FFFFFF`, Sunk `#EFF3E9`.
  - AI Accent: Lavender `#9385F5` (`--color-lavender`, `-50`, `-200`, `-700`).
  - Legacy aliases preserved: `--color-brand` → `#245C3A`, `--color-secondary` → `#173D2B`, `--color-accent` → `#B2371D`.
- **Documentation drift (`docs/DESIGN_SYSTEM.md` vs `src/app/globals.css`):**
  - `docs/DESIGN_SYSTEM.md` still documents **Forest Pine `#0D6E4E`**, **Warm Terracotta `#C85A17`**, **Slate Ink `#1C2420`**, and **`Inter`** font.
  - `src/app/globals.css` header comment still says *"Official Tezly Design System — Phase 1 Foundation"*.
- **Brand tagline drift:**
  - `src/lib/config.ts`: `"Your goals. Your basket. Your budget."`
  - `src/components/landing-page.tsx` & `docs/final-project-status.md`: `"Shop smarter. Live better."`
- **AI Accent violation:**
  - `src/components/blocks.tsx` (`AiPromo`, lines 150–191) renders the AI promo banner using green `brand-50`, `brand-200`, `brand-700`, and `bg-brand` instead of the AI-reserved `lavender-*` tokens.
- **Primitive inconsistency:**
  - Newer pages (`/budget`, `/restock`, `/onboarding`, `/account`, `/assistant`) use `Button`, `Badge`, `Card`, `Field`, `Input`, `Notice` from `src/components/ui.tsx`.
  - Older storefront flows (`/checkout`, `/orders/[id]`, `cart-drawer.tsx`, `location-picker.tsx`, `blocks.tsx`) still mix raw `<button>`/`<input>`/`<section>` elements with `bg-brand`, `rounded-2xl`, and `text-sm` instead of shared primitives and the `--font-sans` scale classes.

## 2. Navigation & Information Architecture

- **Duplicate navigation on guest Landing Page (`/` and `/welcome`):**
  - `RootLayout` renders `<Header />` unconditionally.
  - `LandingPage` renders its own `<nav>` directly underneath `<Header />`.
  - A first-time visitor sees two separate Zuno logos, two Login links, plus irrelevant search/location/cart controls above the marketing hero.
- **Tablet navigation dead zone (`768px–1279px`):**
  - In `src/components/header.tsx`, `DESKTOP_NAV` is `hidden xl:flex` (only ≥1280px).
  - In `src/components/mobile-nav.tsx`, the bottom bar is `md:hidden` (only <768px).
  - Between `768px` and `1279px` (iPads, small laptops), **Shop, Budget, Restock, and Orders links completely disappear** from primary navigation.
- **"Shop" link destination (`/s`):**
  - Clicking **Shop** in the desktop or mobile nav navigates to `/s` with no `?q=` param, which renders an empty search prompt instead of a browsable catalog/categories hub.
- **Mobile nav omits Restock & Orders:**
  - `MobileNav` shows `Home`, `Shop`, `AI`, `Budget`, `Profile`. `Restock` is tucked into the mobile location bar in `header.tsx`; `Orders` is only reachable via Profile.
- **Missing notification bell:**
  - No UI entry point exists for in-app restock/budget notifications despite the `in_app_notifications` schema table.

## 3. Product Visual Quality & Brand Feel

- **Major visual gap — Emoji placeholders everywhere:**
  - Every product card (`ProductTile`), category tile (`category_grid`), product detail hero (`p/[id]`), cart line, and order line uses system emojis (`🥛`, `🥚`, `🧺`, `🛒`).
  - Cross-OS emoji rendering varies wildly (Windows vs macOS vs Android) and reads unmistakably as a **developer prototype**, not a trustworthy Gen Z consumer SaaS grocery app.
- **Positive visual foundations:**
  - Clean rounded card hierarchy (`rounded-2xl` / `rounded-3xl`), restrained border-first shadows, generous whitespace, and clear numeric `tabular-nums` alignment on prices/budgets.
  - Proper `zuno-logo.png` and `zuno-mark.png` raster assets exist in `public/` and are wired into `BrandMark`.
  - Restrained motion keyframes respect `@media (prefers-reduced-motion: reduce)`.

## 4. Responsiveness (Static CSS Audit)

| Breakpoint | Assessment | Key Concerns |
|---|---|---|
| Mobile (`<640px`) | Good intent, needs live verification | `overflow-x-hidden` on `body`, bottom `pb-24` clearance for `MobileNav`, `w-[88px]` sticky sidebar on `/cn/[slug]/[subId]` may cramp names. |
| Tablet (`768px–1279px`) | **Poor** | Primary nav links (`Shop`, `Budget`, `Restock`, `Orders`) are hidden in both `Header` (`xl:flex`) and `MobileNav` (`md:hidden`). |
| Desktop (`≥1280px`) | Good structure | Max-width `7xl` container, 6-column product grid (`xl:grid-cols-6`), full header nav. Floating `Ask Zuno AI` button (`bottom-5 right-5`) may overlap footer content on shorter pages. |

## 5. Accessibility (Static Code Audit)

- **Strengths present in code:**
  - Skip-to-content link (`.skip-link`) targeting `#main-content`.
  - Visible `:focus-visible` outline (`2px solid var(--color-forest)`).
  - WAI-ARIA `combobox` + `listbox` + `Escape` on search suggestions (`header.tsx`).
  - `role="dialog"` + `aria-modal="true"` + `Escape` + body scroll lock on `Sheet` (`sheet.tsx`).
  - `role="progressbar"` with `aria-valuemin`/`max`/`now` on onboarding, budget, and order tracking.
  - `aria-live="polite"` on AI chat and toast notifications.
  - `aria-current="page"` on active nav links and subcategories.
  - `<fieldset>` / `<legend>` on onboarding and checkout radio groups.
  - `@media (prefers-reduced-motion: reduce)` disables animations/transitions.
- **Gaps found:**
  - `Sheet` (`src/components/sheet.tsx`) does **not** trap keyboard focus inside the modal drawer or restore focus to the trigger element on close.
  - `SearchBox` (`header.tsx`) lacks arrow-key (`ArrowDown` / `ArrowUp` / `Enter`) keyboard navigation through the `listbox` suggestions.
  - Some decorative emojis lack `aria-hidden` in `blocks.tsx` (`category_grid`) and `location-gate.tsx`.
  - Contrast ratios on `bg-lime` with `text-deep` and `bg-lavender` with `text-white` (`#9385F5` vs `#FFFFFF` ≈ **3.0:1** — **fails WCAG AA 4.5:1** for normal-size text in chat bubbles, Send button, and floating AI button!).

> **Important Accessibility Catch:** White text (`#FFFFFF`) on Lavender `#9385F5` has a contrast ratio below 4.5:1 (~3.0:1). It is used for normal 14px text in `ChatBox` user bubbles, the `Send` button, and the floating `Ask Zuno AI` button (`src/components/chat.tsx`). Switching those fills to `--color-lavender-700` (`#4F3FB8`) or deepening the primary AI fill is required for WCAG AA compliance.
