# Zuno — Priority Issues Register

Ordered by real product impact across security, data integrity, core functionality, UX, and polish.

---

## Critical (Fix Immediately)

| ID | Issue | Exact Location | Impact |
|---|---|---|---|
| **C-01** | **Cancelled orders are NOT reverted in `purchase_history` or `restock_items`** | `src/lib/orders.ts` (`cancelOrder`) | Cancelled orders continue showing in `/budget` category spend & recent purchases and trigger false `/restock` reminders. |
| **C-02** | **Inventory decrement does not guard against concurrent oversell** | `src/lib/orders.ts` (`payAndPlaceOrder`) | Uses `MAX(0, stock - ?)` without `AND stock >= ?` check; two concurrent checkouts can oversell the last unit. |
| **C-03** | **No Origin / CSRF check on mutating API routes** | `src/middleware.ts` | Middleware is a complete no-op (`NextResponse.next()`). Mutating endpoints rely only on `SameSite=Lax`. |

---

## High (Missing Essential Capabilities or Major UX Failures)

| ID | Issue | Exact Location | Impact |
|---|---|---|---|
| **H-01** | **Duplicate stacked navbars on guest Landing Page** | `src/app/layout.tsx`, `src/components/landing-page.tsx` | Visitors on `/` and `/welcome` see full storefront `<Header />` (search/location/cart) stacked above the landing page's own `<nav>`. |
| **H-02** | **Tablet navigation dead zone (`768px–1279px`)** | `src/components/header.tsx`, `src/components/mobile-nav.tsx` | `DESKTOP_NAV` is `hidden xl:flex` and `MobileNav` is `md:hidden`. Tablet users lose direct links to Shop, Budget, Restock, and Orders. |
| **H-03** | **Post-onboarding `<LocationGate />` wall** | `src/app/onboarding/page.tsx`, `src/app/page.tsx` | New users finish 5-step onboarding, click *"Explore My Zuno"*, and immediately hit a blocking Location Gate because onboarding never asks for location. |
| **H-04** | **Restock `+ Add to basket` inserts `price: 0` into cart** | `src/app/restock/page.tsx` (`addItem`) | Header cart count/subtotal shows ₹0 for added restock items until the user opens the Cart Drawer. |
| **H-05** | **Order support button hidden when `!aiEnabled`** | `src/app/orders/[id]/page.tsx:273` | Users cannot access order support when `ANTHROPIC_API_KEY` is unset, even though `POST /api/ai/support` implements a deterministic fallback. |
| **H-06** | **Budget KPI vs Category Spend math mismatch** | `src/lib/budget.ts` (`getBudgetSummary`) | `spent` sums `orders.bill.grandTotal` (includes fees/tips/donation) while `categorySpend` sums `purchase_history.qty * unitPrice` (items only). |
| **H-07** | **AI chat history drops product cards & `toolsUsed`** | `src/lib/ai/shopping-agent.ts`, `src/lib/db/schema.ts` | Reloading `/assistant` removes all recommended product cards and tool badges, degrading the assistant to plain text. |
| **H-08** | **Broken fallback prompt match for recent purchases** | `src/lib/ai/shopping-agent.ts:375` | UI suggestion *"What can I prepare using my recent purchases?"* does not match `lower.includes("already purchased")`, returning paneer butter masala instead. |
| **H-09** | **WCAG AA contrast failure on Lavender AI buttons/bubbles** | `src/app/globals.css`, `src/components/chat.tsx` | White text (`#FFFFFF`) on `#9385F5` is ~3.0:1 (fails 4.5:1 for normal 14px text in user bubbles, Send button, floating AI button). |
| **H-10** | **No real product photography** | `src/components/product.tsx`, `src/app/p/[id]/page.tsx`, `src/components/blocks.tsx` | System emojis everywhere make the app feel like an early prototype rather than a modern Gen Z SaaS product. |
| **H-11** | **Missing SaaS account fundamentals** | `src/app/account/page.tsx`, `src/app/api/auth/*` | No forgot-password/reset flow, no change-password endpoint/UI, no email verification, no add/edit address on `/account`. |
| **H-12** | **No live browser / E2E verification** | Repository (no Playwright suite) | Zero automated visual or interactive QA across desktop, tablet, and mobile viewports. |

---

## Medium (Incomplete Interactions, Dead Code, Inconsistency)

| ID | Issue | Exact Location | Impact |
|---|---|---|---|
| **M-01** | **`preferredCategories` saved but never used** | `src/lib/goals.ts` (`recommendForGoals`) | Onboarding Step 4 collects preferred categories, yet recommendation ranking ignores them completely. |
| **M-02** | **Dead `in_app_notifications` table & function** | `src/lib/db/schema.ts`, `src/lib/replenishment.ts` | No writer, API route, or bell UI exists for in-app restock/budget alerts. |
| **M-03** | **`AiPromo` uses green instead of AI Lavender token** | `src/components/blocks.tsx:150-191` | Violates `globals.css` rule reserving Lavender for AI-related elements. |
| **M-04** | **Unbounded in-memory rate limiter** | `src/lib/rate-limit.ts` | `buckets` Map never prunes expired keys; `/api/search` & checkout lack rate limits. |
| **M-05** | **Slide-over `ShoppingAssistant` ignores history & auth gate** | `src/components/chat.tsx` | Doesn't load `/api/ai/history` and lets guests call `/api/ai/chat` anonymously without persistence. |
| **M-06** | **Deterministic substitute check only inspects `cart[0]`** | `src/lib/ai/shopping-agent.ts:363` | Asking for cheaper alternatives ignores all other cart items. |
| **M-07** | **`"Shop"` nav links to empty `/s`** | `src/components/header.tsx`, `src/components/mobile-nav.tsx`, `src/app/s/page.tsx` | Lands on a blank search prompt instead of a browsable category/featured catalog hub. |
| **M-08** | **Search filters are client-side only with no pagination** | `src/app/s/page.tsx` | Only filters/sorts the returned batch (≤24 items); no sort/filter on `/cn/[slug]/[subId]`. |
| **M-09** | **`Sheet` lacks focus trap & `SearchBox` lacks arrow-key nav** | `src/components/sheet.tsx`, `src/components/header.tsx` | Keyboard accessibility gaps inside modal drawers and combobox suggestions. |
| **M-10** | **Budget editor ignores server error message** | `src/app/budget/page.tsx:83` | Shows generic `"Could not update budget"` toast instead of Zod validation message. |
| **M-11** | **Uncommitted working tree (113 files)** | Git repo `tezlt-rea-blinkit` | High risk of losing work or mixing fixes without clean baseline commits. |

---

## Low (Polish, Naming & Doc Hygiene)

| ID | Issue | Exact Location | Impact |
|---|---|---|---|
| **L-01** | **Design system doc drift** | `docs/DESIGN_SYSTEM.md` | Still documents `#0D6E4E` + `Inter` instead of `#245C3A` + `Manrope` + `#B7F36B` + `#9385F5`. |
| **L-02** | **Tagline inconsistency** | `src/lib/config.ts` vs `src/components/landing-page.tsx` | Switches between *"Your goals. Your basket. Your budget."* and *"Shop smarter. Live better."* |
| **L-03** | **Legacy `tezly` / `tz_` identifiers** | `package.json`, `globals.css`, `config.ts`, `providers.tsx` | Internal package name, CSS header, cookie (`tz_loc`), and localStorage keys (`tz_cart_*`). |
| **L-04** | **Mid-file import statement** | `src/lib/ai/shopping-agent.ts:510` | `import { eq } from "drizzle-orm";` placed at bottom of file. |
| **L-05** | **Placeholder legal note on Landing Page** | `src/components/landing-page.tsx` | `"Privacy & Terms: pending production legal review"` is plain non-link text. |
| **L-06** | **Decorative emojis missing `aria-hidden`** | `src/components/blocks.tsx`, `src/components/location-gate.tsx` | Minor screen-reader verbosity. |
| **L-07** | **Floating AI button may overlap footer on short desktop pages** | `src/components/chat.tsx` | Fixed `bottom-5 right-5` CTA without bottom clearance. |
