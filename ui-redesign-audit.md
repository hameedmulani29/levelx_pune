# Zuno UI/UX Redesign — Phase UI-0 Audit

**Date:** 2026-12-25
**Repository:** `tezlt-rea-blinkit` (package name `tezly`, customer brand `Zuno`)
**Scope:** Audit of the existing application before visual changes. No Git reset, no discarded work, no schema or API changes.

## 1. Repository state at audit start

- Branch: `main`, last commits: `e18c4f4 first commit`, `8969975 Initial commit from Create Next App`.
- The working tree already contained a large set of uncommitted changes from earlier Zuno work (design-system tokens, SQLite/Drizzle migration, routes such as `/onboarding`, `/assistant`, `/budget`, `/restock`, `/notifications`, `/account/hidden-products`, `/signup`, `/welcome`, and API routes). All of it was kept intact.
- Stack confirmed: Next.js 15.5.4 (App Router), React 19.1, TypeScript strict, Tailwind CSS v4, SQLite + better-sqlite3 + Drizzle ORM, LangChain (optional AI with deterministic fallback), Vitest 5.
- Dependencies: no `lucide-react` or other icon/animation library installed. No new dependency was added.

## 2. Routes inspected

| Route | File | Purpose |
|---|---|---|
| `/` | `src/app/page.tsx` | Guest landing (`LandingPage`) / signed-in home / location gate |
| `/welcome` | `src/app/welcome/page.tsx` | Landing page |
| `/login`, `/signup` | `src/app/login/page.tsx`, `src/app/signup/page.tsx` → `auth-screen.tsx` | Login / signup |
| `/onboarding` | `src/app/onboarding/page.tsx` | 6-step goal, preference, budget, habit, location and review flow |
| `/s` | `src/app/s/page.tsx` | Shop discovery, search results, filters, sort |
| `/cn/[slug]/[subId]` | `src/app/cn/[slug]/[subId]/page.tsx` | Category browsing |
| `/p/[id]` | `src/app/p/[id]/page.tsx` | Product detail |
| `/assistant` | `src/app/assistant/page.tsx` + `chat.tsx` | Full-page AI assistant and drawer |
| `/budget` | `src/app/budget/page.tsx` | Budget dashboard |
| `/restock` | `src/app/restock/page.tsx` | Smart restock |
| `/checkout` | `src/app/checkout/page.tsx` | Cart review, address, simulated payment |
| `/orders`, `/orders/[id]` | `src/app/orders/page.tsx`, `src/app/orders/[id]/page.tsx`, `orders-list.tsx` | Order history and detail |
| `/notifications` | `src/app/notifications/page.tsx` | Notification center |
| `/account` | `src/app/account/page.tsx` | Profile and settings |
| `/account/hidden-products` | `src/app/account/hidden-products/page.tsx` | Hidden recommendations |
| `error.tsx`, `not-found.tsx` | `src/app/error.tsx`, `src/app/not-found.tsx` | Error and empty states |
| Shared shell | `layout.tsx`, `app-shell.tsx`, `header.tsx`, `mobile-nav.tsx`, `footer.tsx`, `cart-drawer.tsx`, `location-picker.tsx`, `location-gate.tsx`, `sheet.tsx`, `providers.tsx` | Global layout and overlays |

## 3. Design tokens and global CSS

- `src/app/globals.css` already defined the Zuno palette (Fresh Lime `#B7F36B`, Forest `#245C3A`, Deep `#173D2B`, Mint `#E9F7DF`, Canvas `#F7F8F2`, Coral, Lavender `#9385F5`, Yellow), Manrope scale, radii, shadows and reduced-motion rules.
- Header comment still said “Official Tezly Design System”. Fixed.
- `.skeleton` used opacity pulsing instead of a shimmer. Fixed with a restrained shimmer.
- `APP_TAGLINE` in `src/lib/config.ts` was still “Your goals. Your basket. Your budget.”, not the required “Shop Smarter. Live Better.”. Fixed across config, home layout title and AI positioning text.

## 4. Main visual and consistency problems found

1. **Emoji-heavy interface chrome.** Landing goal cards and feature cards, onboarding goal cards, shop goal chips, account quick links, empty states, restock cards, order rows, chat avatars and checkout summaries used emoji as icons. This conflicted with the “consistent icon system / reduce emoji” requirement.
2. **Landing page hierarchy gaps.** Missing distinct product-recommendation, smart-restock and trust/privacy sections; the hero CTA group lacked a clear Login action; the hero preview was emoji-based; the page closed with a thin legal strip instead of a proper footer.
3. **Fabricated default goals on the homepage.** Signed-out or new users saw two invented goal chips (`save_money`, `eat_healthier`) even without goal data. Removed so sections only appear from real data.
4. **Interactive nesting in product cards.** `AddButton` and the feedback control sat inside a `<Link>`, causing invalid nesting and fragile keyboard behavior.
5. **Mixed raw controls.** Checkout, order detail, location gate/picker and blocks used raw buttons with alias tokens (`bg-brand`, `hover:bg-brand-hover`) instead of shared `Button` / `Input` / `Select`.
6. **Duplicated icon code.** Header and mobile nav each defined their own inline SVGs with inconsistent sizes.
7. **Inconsistent corner radii and pills.** Mix of `rounded-3xl` (24px) cards and pill chips everywhere; product labels and filter chips used full pills where a small-radius tag reads calmer.
8. **Missing goal clarity in nav.** Desktop nav said “Budget” and “AI” instead of “My Budget” and “AI Assistant”.
9. **Footer copy drift.** Footer claimed “10-min express” although ETAs come from the nearest store.

## 5. Product imagery finding

- `public/products/` contains verified local images registered in `VERIFIED_PRODUCT_IMAGES` (`src/lib/product-visuals.ts`).
- For products without a verified photo, `ProductVisual` shows a product-accurate icon on a neutral Zuno surface, not a random stock image. Tests in `product-visuals.test.ts` lock that behavior.
- Decision: keep the verified-photo-first behavior and the honest product-accurate fallback. Replace emoji only in interface chrome (goals, categories, navigation, empty states, controls) and route repeated product thumbnails through the shared `ProductVisual`.

## 6. Redesign plan executed after this audit

- **UI-1:** shared icon system (`src/components/icons.tsx`), token/comment/tagline cleanup, shimmer skeleton, icon-based `EmptyState`.
- **UI-2:** landing page rebuild, homepage goal and restock improvements, header/mobile-nav consistency.
- **UI-3:** product card structure, shop goal/category icons, category breadcrumb, checkout shared controls and product thumbnails.
- **UI-4:** account quick links, hidden products, orders, restock, notifications, budget and assistant icon updates.
- **UI-5:** error/not-found/location states, footer, small-screen wrapping checks.
- **UI-6:** build, test, local browser spot checks (documented honestly in the visual QA report).
