# Zuno — Page-by-Page Audit

**Live Browser Inspection:** **Not tested** (Chrome `DevToolsActivePort` unavailable). All observations below are verified directly against source files in `src/app/` and `src/components/`.

Status legend: **Verified working** | **Partially working** | **Broken** | **Missing** | **Not tested**

---

## 1. Global Shell (`src/app/layout.tsx`)

- **Renders on every route:** `<Header />`, `<main id="main-content">`, `<Footer />`, `<MobileNav />`, `<CartDrawer />`, `<LocationPicker />`, `<ShoppingAssistant />`.
- **Issues:**
  - Wraps guest landing page (`/` and `/welcome`) inside the full storefront shell, causing **two stacked navbars** and an irrelevant location/search/cart header on a marketing landing page.
  - `src/app/error.tsx` and `src/app/not-found.tsx` exist and use semantic tokens; functional behavior in browser is **Not tested**.
- **Status:** Partially working.

## 2. `/` — Guest Landing Page & `/welcome`

- **Files:** `src/app/page.tsx`, `src/app/welcome/page.tsx`, `src/components/landing-page.tsx`.
- **Intended:** Clean, modern Gen Z SaaS landing page explaining *Shop Smarter. Live Better.* with one cohesive navbar and clear CTAs.
- **Actual:** Renders a 9-section marketing layout (`#top`, `#goals`, `#how-it-works`, `#features`, AI illustrative preview, budget illustrative view, final CTA, legal note) when `!loc?.storeId && !user` (on `/`) or unconditionally on `/welcome`.
- **Deficiencies:**
  - **Duplicate navbars:** App `<Header />` + `LandingPage` internal `<nav>` stack on top of each other.
  - **Tagline drift:** Hero uses *"Shop smarter. Live better."* while `src/lib/config.ts` exports `APP_TAGLINE = "Your goals. Your basket. Your budget."`.
  - **Illustrative vs real:** Preview cards are clearly labeled *"Illustrative preview"* (honest), but there is zero visual product photography or interactive preview.
  - **Placeholder footer note:** `"Privacy & Terms: pending production legal review"` is plain non-link text.
- **Status:** Partially working (rendered visual appearance: **Not tested**).

## 3. `/` — Personalized Homepage (Location Set)

- **Files:** `src/app/page.tsx`, `src/components/blocks.tsx`, `src/lib/layouts.ts`, `src/lib/goals.ts`.
- **Intended:** Goal-driven, personalized dashboard blending shopping, budget snapshot, restock strip, and recommendations.
- **Actual:** When `loc?.storeId` is present, renders: Welcome hero with time greeting + goal chips → Budget snapshot card → *Picked for your goals* rail → *Good choices. Better prices.* (≤₹99) → *Easy ideas for your day* → *Your recent picks* → *Running low?* (if due) → `BlockRenderer` (`ai_promo`, `category_grid`, 6 category `product_rail`s).
- **Deficiencies:**
  - **Location Gate trap after onboarding:** Signed-in users completing `/onboarding` are redirected to `/`. Because onboarding never collects a location, they immediately hit `<LocationGate />` instead of their personalized homepage.
  - **Color-token violation:** `AiPromo` in `src/components/blocks.tsx` (lines 150–191) uses green `brand-*` classes instead of the AI-reserved `lavender-*` palette.
  - **Emoji-only visuals:** All products and categories render emojis instead of product photography.
  - **Guest fallback goals:** Signed-out users with a location silently get hardcoded `save_money` + `eat_healthier` recommendations.
  - **Hardcoded footer/CTA search links:** `"Explore value ›"` links to `/s?q=dal`, `"Browse essentials →"` links to `/s?q=milk` instead of category routes.
- **Status:** Partially working (rendered visual appearance: **Not tested**).

## 4. `/login` & `/signup`

- **Files:** `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/components/auth-screen.tsx`.
- **Intended:** Clean, modern auth with login/signup, password visibility toggle, validation, and password recovery.
- **Actual:** Shared `AuthScreen` client component with mode tabs (`Log in` / `Sign up`), optional name on signup, email, `PasswordInput`, confirm password, scrypt-backed API calls, and redirect to `/onboarding` when `needsOnboarding === true`.
- **Deficiencies:**
  - **Missing:** No *"Forgot password?"* flow or link.
  - **Missing:** No email verification notice or resend flow.
  - **Missing:** No password strength indicator beyond 8-character minimum.
  - **Layout:** Centered card inside the full storefront header/footer shell (extra visual clutter for auth screens).
- **Status:** Partially working (rendered visual appearance: **Not tested**).

## 5. `/onboarding`

- **Files:** `src/app/onboarding/page.tsx`, `src/app/api/goals/route.ts`, `src/lib/goals.ts`.
- **Intended:** Frictionless 5-step wizard: Goals → Diet/Allergies → Budget → Shopping Frequency/Categories → Summary.
- **Actual:** All 5 steps are implemented with progress bar, presets, validation, and persistence via `PUT /api/goals`. Pre-loads existing goals/preferences/budget for returning users.
- **Deficiencies:**
  - **Missing location step:** Doesn't let new users pick their delivery area, causing them to hit `<LocationGate />` right after clicking *"Explore My Zuno"*.
  - **Dead preference field:** `preferredCategories` (Step 4) is saved to SQLite `user_preferences.preferred_categories`, **but `recommendForGoals()` in `src/lib/goals.ts` never reads or scores by it**.
  - **Signed-out state:** Renders `EmptyState` rather than allowing a guest preview of the onboarding goals.
  - **Edge case:** Clearing the budget number input sets `budgetAmount` to `0` (handled by validation, but input shows `0` instead of empty string).
- **Status:** Partially working.

## 6. `/s` — Search & Discovery

- **Files:** `src/app/s/page.tsx`, `src/app/api/ai/search/route.ts`, `src/lib/ai/search.ts`.
- **Intended:** Fast grocery search with natural-language AI query parsing, filters, and sort.
- **Actual:** Client component calling `POST /api/ai/search` (FTS5 keyword search when `words <= 2` or `!aiEnabled`, LLM query parsing otherwise). Provides client-side sort (`relevance`, `price_asc`, `price_desc`), price cap (`≤50/100/200`), `In stock only`, and `On offer` toggles.
- **Deficiencies:**
  - **Missing category/brand/diet filters** on the search page.
  - **Client-side only filtering:** Filters apply only to the returned batch (up to 24 results), not across the full SQLite store catalog.
  - **No pagination / load more** UI even though `keywordSearch` accepts an `offset`.
  - **Empty query `/s`:** Shows a plain `EmptyState` rather than trending categories or popular items (despite `"Shop"` in the desktop/mobile nav linking directly to `/s`!).
- **Status:** Partially working.

## 7. `/cn/[slug]/[subId]` — Category Browse

- **Files:** `src/app/cn/[slug]/[subId]/page.tsx`, `src/lib/catalog.ts`.
- **Intended:** Category + subcategory browser with clear navigation and product grid.
- **Actual:** Server Component rendering breadcrumb, sticky subcategory sidebar (`aria-current="page"`), item count, and `ProductGrid`.
- **Deficiencies:**
  - **No sort or filter controls** (unlike `/s`).
  - **Emoji-only subcategory icons & product images.**
  - **Narrow mobile sidebar (`w-[88px]`):** Long subcategory names truncate tightly to 2 lines next to a 2-column grid (visual fit: **Not tested**).
- **Status:** Partially working.

## 8. `/p/[id]` — Product Detail Page

- **Files:** `src/app/p/[id]/page.tsx`, `src/lib/catalog.ts`.
- **Intended:** Rich product detail page with real imagery, nutrition/attributes, pack sizes, stock status, goal fit, and substitutes.
- **Actual:** Server Component showing huge emoji placeholder (`text-[8rem] sm:text-[10rem]`), breadcrumb, brand, title, delivery ETA badge, pack size selector with `AddButton`, MRP discount badge, description, attribute `<dl>`, and related products rail.
- **Deficiencies:**
  - **No real product photography** (a giant emoji in an `aspect-square` box looks prototype-grade).
  - **No goal-fit badge or restock cycle info** (e.g., "Matches Build Muscle" or "Typically restocked every ~7 days").
  - **No out-of-stock substitute section** directly on `/p/[id]`.
- **Status:** Partially working.

## 9. `/assistant` — Full-Page AI Shopping Assistant

- **Files:** `src/app/assistant/page.tsx`, `src/components/chat.tsx`, `src/app/api/ai/chat/route.ts`, `src/app/api/ai/history/route.ts`.
- **Intended:** Persistent, goal- and budget-aware AI shopping companion with verified catalog cards and confirmation before adding to cart.
- **Actual:** Full-page `ChatBox` reusing `GET/DELETE /api/ai/history`. Clearly displays *"Deterministic fallback mode (no API key)"* badge when `!aiEnabled`.
- **Deficiencies:**
  - **History drops product cards:** `saveConversationMessage()` (`src/lib/ai/shopping-agent.ts`) only saves plain text `user`/`assistant` messages. Reloading `/assistant` loses all interactive product cards and `toolsUsed` chips.
  - **Broken suggested prompt in fallback mode:** Suggestion *"What can I prepare using my recent purchases?"* does not match `lower.includes("already purchased")` in `runDeterministicAssistant()`, so it falls through to paneer butter masala.
  - **Limited substitute check in fallback:** Only checks alternatives for `ctx.cart[0]`.
  - **No conversation list / multiple threads:** Single hardcoded `convId = user-${user.id}`.
  - **Slide-over drawer (`ShoppingAssistant`) mismatch:** Does not load persisted history and does not prompt signed-out users to sign in (lets guests chat anonymously without persistence).
- **Status:** Partially working / Broken edge cases.

## 10. `/budget` — Budget Dashboard

- **Files:** `src/app/budget/page.tsx`, `src/app/api/budget/route.ts`, `src/lib/budget.ts`.
- **Intended:** Clear, trustworthy spending dashboard with weekly/monthly limits, category budgets, insights, and reconciliation with real orders.
- **Actual:** Editor for period, total budget, savings target, and 6 optional category budgets. Progress bar, 3 summary KPIs, deterministic insights, category spend bars, recent purchases, and AI shortcut button.
- **Deficiencies:**
  - **Math reconciliation mismatch:** `spent` sums `orders.bill.grandTotal` (includes delivery, handling, surge, tip, donation), while `categorySpend` sums `purchase_history.qty * unitPrice` (items subtotal only). Users can see totals that don't add up.
  - **Cancelled order pollution:** Because `cancelOrder()` never deletes from `purchase_history`, cancelled orders continue appearing in `categorySpend` and `recentPurchases`!
  - **Generic error toast:** `save()` ignores the server's JSON error message on non-OK responses.
  - **No period history / trend chart** (only current week or current month).
- **Status:** Partially working.

## 11. `/restock` — Smart Restock Reminders

- **Files:** `src/app/restock/page.tsx`, `src/app/api/replenishment/route.ts`, `src/app/api/replenishment/[id]/route.ts`, `src/lib/replenishment.ts`.
- **Intended:** Transparent consumption tracking and smart in-app restock reminders with accurate one-tap add to basket.
- **Actual:** Lists `restock_items` with honest confidence badges (`Initial estimate`, `From past orders`, `Your schedule`), snooze 3d, dismiss, disable/enable, cycle selector dropdown (2–60 days), and `+ Add to basket`.
- **Deficiencies:**
  - **Cart price bug (`price: 0`):** `addItem()` in `src/app/restock/page.tsx` line 47 inserts items with `price: 0` (`cart.setQty({ ..., price: 0 })`), temporarily corrupting the header cart total until the user opens the Cart Drawer.
  - **Cancelled order pollution:** Cancelled orders still generate/update restock reminders.
  - **Dead notification table:** `in_app_notifications` and `listInAppNotifications()` exist, but nothing ever creates or displays in-app notifications (no bell icon, no unread badge).
- **Status:** Partially working.

## 12. `/checkout`, `/orders`, `/orders/[id]`

- **Files:** `src/app/checkout/page.tsx`, `src/app/orders/page.tsx`, `src/app/orders/[id]/page.tsx`, `src/components/orders-list.tsx`, `src/lib/orders.ts`.
- **Intended:** Smooth 2-step checkout with stock verification, payment simulation, filterable order history, live simulated tracking, cancel, reorder, and support.
- **Actual:**
  - `/checkout`: Address selector + inline new address form, stock/price verification (`POST /api/checkout/session`), payment method radio fieldset, explicit `"Demo"` banner, simulated success & failure buttons.
  - `/orders`: Server-protected redirect to `/login?next=/orders`, client tabs (`All`, `Active`, `Delivered`, `Cancelled`).
  - `/orders/[id]`: Live polling tracking progress bar, rider card, timeline, bill breakdown, reorder button, cancel-before-packing confirmation, optional support chat.
- **Deficiencies:**
  - **Hidden support chat bug:** `src/app/orders/[id]/page.tsx` line 273 gates the support chat button on `{aiEnabled && ...}` even though `POST /api/ai/support` explicitly provides a working deterministic fallback when `!aiEnabled`!
  - **No stock decrement guard:** `payAndPlaceOrder` uses `MAX(0, stock - ?)` without verifying `stock >= ?`.
  - **Cancel doesn't revert `purchase_history` / `restock_items`.**
  - **No address edit/delete inside checkout.**
  - **Demo payment only** (clearly disclosed, not production-ready).
- **Status:** Partially working.

## 13. `/account` — Profile & Settings

- **Files:** `src/app/account/page.tsx`, `src/app/api/account/route.ts`, `src/app/api/addresses/route.ts`.
- **Intended:** Full SaaS account hub: profile editing, password/security controls, address CRUD, goals/budget summary, notifications, account deletion.
- **Actual:** Profile overview with inline name/phone editor, logout, 6 quick-navigation cards, saved addresses list with delete confirmation, privacy copy, and destructive delete-account confirmation (`DELETE /api/account` with `{ confirmation: "DELETE" }`).
- **Deficiencies:**
  - **Missing:** Cannot **add or edit** saved addresses from `/account` (only delete; adding is hidden inside `/checkout`).
  - **Missing:** No password change UI or API route.
  - **Missing:** No inline summary of active goals, diet, or budget limit.
  - **Missing:** No notification preferences / in-app notification inbox.
- **Status:** Partially working.
