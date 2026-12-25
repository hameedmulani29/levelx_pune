# Zuno — Evidence-Based Recovery Roadmap

**Constraints respected:** Preserve existing Next.js 15 + Drizzle + SQLite architecture. Do **not** introduce Supabase. Do **not** rewrite working modules unnecessarily. Do **not** fabricate product data or fake AI responses.

---

## 1. Keep / Fix / Build / Remove Decisions

- **Retain as-is (strong foundation):**
  - SQLite + Drizzle + FTS5 schema & `check-setup.ts` (`src/lib/db/`).
  - Salted `scrypt` password hashing & SHA-256 cookie sessions (`src/lib/auth.ts`).
  - Haversine store resolution & server-side cart pricing (`src/lib/catalog.ts`, `src/lib/pricing.ts`).
  - Atomic payment session double-spend guard & simulated order tracking (`src/lib/orderSim.ts`).
  - Core `ui.tsx` primitives & `Manrope` / Forest / Lime / Mint design tokens (`src/app/globals.css`).
- **Fix (bugs & regressions):**
  - Order cancellation rollback (`C-01`), inventory stock guard (`C-02`), CSRF Origin middleware (`C-03`).
  - Duplicate landing navbar (`H-01`), tablet nav gap (`H-02`), post-onboarding location step (`H-03`).
  - Restock `price: 0` cart bug (`H-04`), hidden support button (`H-05`), budget reconciliation (`H-06`).
  - AI fallback prompt match (`H-08`), Lavender WCAG contrast (`H-09`), `AiPromo` color (`M-03`), rate limiter pruning (`M-04`).
- **Build (missing essentials):**
  - Structured AI message persistence (`products` + `toolsUsed` JSON in `ai_messages`) + multi-conversation list.
  - Real product image pipeline (`image_url` column + CDN/local curated assets).
  - Address add/edit on `/account`, password change & reset flow.
  - In-app notifications API + header bell UI (wiring existing `in_app_notifications`).
  - Playwright E2E test suite covering desktop, tablet, and mobile viewports.
  - Server-side search filters + pagination and browsable `/s` landing state.
- **Remove / Consolidate:**
  - Eliminate duplicate landing `<nav>` when inside app shell (or use a route-group marketing layout `(marketing)/layout.tsx`).
  - Update `docs/DESIGN_SYSTEM.md` so there is a single source of truth for tokens & tagline.
  - Move `import { eq }` to top of `src/lib/ai/shopping-agent.ts`.
  - Clean legacy `Tezly` naming in `package.json` & CSS comments (keep `tz_` cookie/storage migration safe if needed).

---

## 2. Prioritized Recovery Phases

### Phase A — Stabilize & Protect (Baseline + Critical Fixes)
**Goal:** Lock down working code, fix data integrity, and close security gaps.
1. Commit current working tree into a clean baseline branch/commit before making further edits (`M-11`).
2. Fix `cancelOrder()` (`src/lib/orders.ts`) inside the same SQLite transaction to delete/mark `purchase_history` rows for the cancelled `orderId` and refresh affected `restock_items` (`C-01`).
3. Guard inventory decrement in `payAndPlaceOrder()` with `AND stock >= ?`, throwing `CheckoutError` if `changes !== 1` (`C-02`).
4. Implement strict `Origin` header validation for mutating `/api/*` routes in `src/middleware.ts` (`C-03`).
5. Add TTL pruning to `src/lib/rate-limit.ts` and apply limits to checkout and search endpoints (`M-04`).
6. Add Vitest integration tests covering cancel rollback, oversell guard, and budget reconciliation.

**Exit Criteria:** All existing + new tests pass; cancelled orders no longer affect `/budget` or `/restock`.

---

### Phase B — Core UX & Navigation Repair
**Goal:** Fix the broken user journeys and visual/accessibility blockers.
1. Split guest marketing pages (`/` guest, `/welcome`) from the storefront app shell so there is **only one navbar** (`H-01`). Align tagline consistently across `config.ts`, `landing-page.tsx`, and docs (`L-02`).
2. Fix tablet navigation gap (`768px–1279px`): show primary links at `md:`/`lg:` or provide a clean tablet drawer (`H-02`).
3. Add a lightweight Location step (or inline area picker) to `/onboarding` so new users land directly on their personalized homepage instead of `<LocationGate />` (`H-03`).
4. Turn empty `/s` (no `?q=`) into a browsable catalog/categories view (`M-07`).
5. Fix `addItem()` on `/restock` to look up live store price via `/api/cart/price` (or pass price from server) instead of `price: 0` (`H-04`).
6. Remove the `{aiEnabled && ...}` guard on the support chat button in `src/app/orders/[id]/page.tsx` so fallback support works (`H-05`).
7. Fix `AiPromo` in `src/components/blocks.tsx` to use AI-reserved `lavender-*` tokens (`M-03`).
8. Darken primary Lavender fill / white-text contrast to pass WCAG AA ≥ 4.5:1 (`H-09`). Add focus trap to `Sheet` and arrow-key nav to `SearchBox` (`M-09`).

**Exit Criteria:** Clean single-nav landing page, working tablet nav, seamless signup → onboarding → homepage journey, WCAG AA contrast pass.

---

### Phase C — Product Truth: Budget, AI Memory & Personalization
**Goal:** Make every advertised smart feature genuinely accurate and cohesive.
1. Reconcile `/budget`: clearly separate *Items spend* (reconciles with `categorySpend`) from *Fees, tips & donations* (total `grandTotal`) (`H-06`). Surface server error messages on save (`M-10`).
2. Wire `user_preferences.preferred_categories` into `recommendForGoals()` scoring (`src/lib/goals.ts`) (`M-01`).
3. Extend `ai_messages` with nullable `meta` JSON column to persist `products` cards & `toolsUsed`; reload them on `/assistant` (`H-07`). Sync `ShoppingAssistant` drawer with history and prompt guests to sign in before saving (`M-05`).
4. Fix fallback assistant `"recent purchases"` prompt matching & inspect all cart items for cheaper substitutes (`H-08`, `M-06`).
5. Wire `in_app_notifications` to generate due restock / ≥80% budget alerts + add `/api/notifications` + header bell UI (`M-02`).

**Exit Criteria:** Budget math reconciles to the rupee; AI history preserves interactive cards; onboarding preferences visibly shape recommendations.

---

### Phase D — Account Completeness, Visual Media & Live QA
**Goal:** Bridge the gap from working prototype to polished consumer SaaS.
1. Add address **create/edit** UI & `PATCH /api/addresses` on `/account`; add inline goals/diet/budget summary; add change-password endpoint & UI (`H-11`).
2. Add `image_url` to `products` schema and replace emoji placeholders with real optimized product photography (`next/image`) (`H-10`).
3. Move `/s` filtering/sorting to SQLite queries with pagination (`offset` / Load More) and add sort/filter controls to `/cn/[slug]/[subId]` (`M-08`).
4. Standardize remaining legacy pages (`/checkout`, `/orders/[id]`, `cart-drawer.tsx`, `location-picker.tsx`) onto `src/components/ui.tsx` primitives.
5. Update `docs/DESIGN_SYSTEM.md` to match `globals.css` (`L-01`).
6. Enable Chrome remote debugging / add Playwright E2E suite testing guest landing, signup, onboarding, search, cart, checkout, cancel, budget, restock, and AI across **desktop (1280×800), tablet (900×800), and mobile (390×844)** (`H-12`).

**Exit Criteria:** Visual & functional parity verified in a real browser across all 3 viewports.

---

### Phase E — Production Readiness (Separate Launch Gate)
Only after Phases A–D pass live QA:
- Real payment gateway integration (Razorpay/Stripe test → live).
- Email verification + token-based password reset via transactional email provider.
- Legal Privacy Policy & Terms pages (`L-05`).
- Persistent-volume deployment (Railway / Fly.io / Docker VPS) with automated online SQLite backup job.
- `npm audit` vulnerability triage & CI Playwright job.
