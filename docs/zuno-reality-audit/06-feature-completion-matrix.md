# Zuno — Feature Completion Matrix

Scoring definitions:
- **0–20:** Mostly missing or non-functional.
- **21–40:** Basic implementation, major gaps.
- **41–60:** Partially functional, significant deficiencies.
- **61–80:** Mostly implemented, needs refinement.
- **81–100:** Meets intended requirements and has been tested.

Visual Completion and Functional Completion are scored separately based strictly on repository evidence. Live browser rendering was **Not tested** (Chrome `DevToolsActivePort` unavailable).

---

| # | Product Area | Intended Experience | Visual Score (0–100) | Functional Score (0–100) | Status | Key Gaps Blocking 81+ |
|---|---|---|---:|---:|---|---|
| 1 | **Brand Identity & Global Design System** | Cohesive Gen Z palette, `Manrope`, consistent primitives, single tagline, strict AI accent | 58 | 62 | Partially working | `docs/DESIGN_SYSTEM.md` drift; `AiPromo` uses green instead of Lavender; `white` on `#9385F5` contrast fails WCAG AA (~3.0:1); `tezly`/`tz_` remnants; mixed raw buttons vs `ui.tsx`. |
| 2 | **Landing Page (`/` guest, `/welcome`)** | Single-nav SaaS marketing page with crisp visuals & clear CTA | 48 | 55 | Partially working | **Duplicate stacked navbars** (`Header` + `LandingPage` `<nav>`); tagline mismatch; illustrative-only emoji cards; non-link placeholder legal note. |
| 3 | **Auth & Onboarding (`/login`, `/signup`, `/onboarding`)** | Smooth signup/login, recovery, 5-step goals + location setup | 65 | 60 | Partially working | Missing forgot-password, change-password, email verification; onboarding skips location (triggers `<LocationGate />` wall); `preferredCategories` ignored in ranking. |
| 4 | **Personalized Homepage (`/` with location)** | Goal-first daily dashboard with real recommendations, budget, restocks | 55 | 60 | Partially working | Emoji-only cards; `AiPromo` green token bug; hardcoded `/s?q=` links; guest default goals; no location step from onboarding. |
| 5 | **Product Discovery & Recommendations (`/s`, `/cn/[slug]/[subId]`)** | Rich browsing with real photos, server-side filters, pagination, category hub | 45 | 68 | Partially working | Emoji placeholders; `"Shop"` nav lands on empty `/s`; client-side only filtering (≤24 items); no pagination UI; no sort/filter on `/cn/[slug]/[subId]`. |
| 6 | **Product Details & Cart (`/p/[id]`, `CartDrawer`)** | Photography, goal fit, restock hints, substitutes, live server-priced cart | 50 | 72 | Partially working | Giant emoji hero on `/p/[id]`; no goal-fit badge or substitutes on PDP; `CartDrawer` lacks `Sheet` focus trap; `/restock` adds items with `price: 0`. |
| 7 | **AI Shopping Assistant (`/assistant`, drawer)** | Persistent multi-thread AI with verified catalog cards & reliable fallback | 60 | 42 | Partially working | Live Claude LLM **Not tested** (no key); history drops product cards & `toolsUsed`; broken `"recent purchases"` prompt in fallback; drawer skips history & auth gate; single thread. |
| 8 | **Budget Dashboard (`/budget`)** | Accurate weekly/monthly spending, reconciled categories, trends | 60 | 64 | Partially working | `spent` (`grandTotal`) ≠ `categorySpend` (`qty * unitPrice`); cancelled orders pollute categories & recent purchases; generic error toast; no history chart. |
| 9 | **Smart Restock Reminders (`/restock`)** | Accurate consumption tracking, honest confidence, passive notifications | 55 | 52 | Partially working | `addItem` inserts `price: 0` into cart; cancelled orders create/update reminders; `in_app_notifications` table is completely dead (no writer/API/UI). |
| 10 | **Checkout & Orders (`/checkout`, `/orders`, `/orders/[id]`)** | Reliable atomic checkout, real payment or clean demo, cancel rollback, support | 60 | 66 | Partially working | `cancelOrder` leaves `purchase_history` & `restock_items`; stock decrement missing `stock >= qty`; support button hidden when `!aiEnabled`; demo payment only. |
| 11 | **Profile & Settings (`/account`)** | Full account hub: profile, password, address CRUD, goals summary, delete | 58 | 48 | Partially working | Cannot add or edit addresses from `/account`; no change-password UI/API; no inline goals/budget summary; no notification settings. |

---

## Overall Averages

- **Average Visual Completion:** **56 / 100** (static assessment; rendered QA **Not tested**)
- **Average Functional Completion:** **59 / 100**
- **Test Status Summary:** Static checks (`typecheck`, `lint`, `vitest`: 19/19) **Verified working**. Live browser & LLM tests **Not tested**.
