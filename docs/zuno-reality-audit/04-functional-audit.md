# Zuno — Functional Audit

Status legend:
- **Verified working:** Confirmed in code and/or automated tests (`vitest` / `tsc` / `eslint`).
- **Partially working:** Core flow exists in code, but has concrete bugs, gaps, or incomplete UX.
- **Broken:** Confirmed defect in actual logic or user flow.
- **Missing:** Intended product capability not implemented in repository.
- **Not tested:** Requires live browser or external API key not available during this audit.

---

## 1. Core Flows Breakdown

| Capability | Status | Evidence / Exact Location |
|---|---|---|
| **Static typecheck, lint & unit tests** | Verified working | `npm run typecheck`, `npm run lint`, `npm test` (5 files, 19 tests) all pass. |
| **SQLite schema & FTS5 setup** | Verified working | `scripts/check-setup.ts` confirms 21 tables + `products_fts` (191 rows) in `data/zuno.db`. |
| **Location → Nearest store resolution** | Verified working | `src/lib/catalog.ts`, `POST /api/location`, `tz_loc` cookie; Haversine logic tested. Live browser GPS **Not tested**. |
| **Signup / Login / Logout / Session cookie** | Verified working | `src/lib/auth.ts`, `/api/auth/*`; salted `scrypt` + SHA-256 token hash + HttpOnly `SameSite=Lax`. |
| **Password reset / Forgot password** | Missing | No UI, token table, email sender, or API route. |
| **Change password while signed in** | Missing | Not present in `/account` or `/api/account`. |
| **Email verification** | Missing | Users become active immediately on signup. |
| **Account deletion (`DELETE /api/account`)** | Verified working | Requires `{ confirmation: "DELETE" }`; cascades through FKs & clears session cookie. |
| **Onboarding wizard (5 steps)** | Partially working | Saves goals, diet, allergies, frequency, preferredCategories, budget via `PUT /api/goals`. Missing location step; `preferredCategories` is **unused** by recommender. |
| **Personalized homepage recommendations** | Partially working | `recommendForGoals()` in `src/lib/goals.ts` ranks in-stock items by goal keywords & filters diet/allergies. Ignores `preferredCategories`. |
| **Search (`keyword` + `FTS5`)** | Verified working | `GET /api/search`, `POST /api/ai/search` fallback. Filter/sort in `/s` is client-side only on returned batch (no pagination UI). |
| **Search (`AI query parsing`)** | Not tested | `src/lib/ai/search.ts` requires `ANTHROPIC_API_KEY` (currently empty in `.env.local`). |
| **Category browsing (`/cn/[slug]/[subId]`)** | Verified working | Server-rendered subcategories & live store stock. No sort/filter controls. |
| **Product details (`/p/[id]`)** | Partially working | Pack sizes, MRP, attributes, related rail work. Missing goal-fit badge, substitutes, real photos. |
| **Cart drawer & server-side pricing** | Verified working | `POST /api/cart/price`, `src/lib/pricing.ts` (8 passing unit tests). Fees, tip, ₹1 charity, stock caps, free delivery bar. |
| **Unavailable item substitutes** | Partially working | `POST /api/ai/substitutes` returns same-category/FTS5 fallback when `!aiEnabled`. LLM picker **Not tested**. |
| **Add to basket from `/restock`** | **Broken** | `src/app/restock/page.tsx:47` sets `price: 0` when adding to cart, corrupting header cart total until Cart Drawer opens and re-prices. |
| **AI Shopping Assistant (LangGraph Claude)** | Not tested | `src/lib/ai/shopping-agent.ts` cannot run live LLM (`ANTHROPIC_API_KEY` empty). |
| **AI Shopping Assistant (Fallback mode)** | **Broken** (edge cases) | 1) Prompt `"What can I prepare using my recent purchases?"` fails to match `lower.includes("already purchased")`. 2) Substitutes only check `cart[0]`. 3) `saveConversationMessage` drops `products` cards & `toolsUsed`, so reloading `/assistant` loses cards. |
| **AI slide-over drawer (`ShoppingAssistant`)** | Partially working | Reuses `ChatBox`, but does not load persisted history and allows guest calls without persistence/sign-in gate. |
| **AI Conversation History (`/api/ai/history`)** | Partially working | User-scoped `GET`/`DELETE`, single hardcoded thread `user-${user.id}`, text only (no product cards). |
| **Budget summary & category spend (`/budget`)** | **Broken** (reconciliation) | `spent` sums `orders.bill.grandTotal` (with fees/tips/donation) while `categorySpend` sums `purchase_history.qty * unitPrice` (items only). Cancelled orders still pollute `categorySpend` & `recentPurchases`. |
| **Smart restock reminders (`/restock`)** | Partially working | Purchase logging, honest confidence badges, snooze/dismiss/disable/cycle override work. Polluted by cancelled orders; `price: 0` add-to-cart bug. |
| **In-app notifications (`in_app_notifications`)** | Missing | Schema table + `listInAppNotifications()` exist, but zero writers, zero API routes, zero UI. |
| **Checkout payment session & atomic order** | Partially working | Double-spend guard (`status = 'open'`) & atomic transaction work; **stock decrement lacks `AND stock >= ?` check** (oversell risk under concurrency). Demo payment only. |
| **Order cancellation & restock** | **Broken** (data integrity) | `cancelOrder()` (`src/lib/orders.ts`) restores `inventory.stock` and sets `status = 'cancelled'`, **but never reverts `purchase_history` or `restock_items`**. |
| **Live simulated order tracking (`/orders/[id]`)** | Verified working | `simulateStatus()` tested (`orderSim.test.ts`). Browser polling **Not tested**. |
| **Order support chat (`/orders/[id]` + `/api/ai/support`)** | **Broken** (UI mismatch) | Button is hidden when `!aiEnabled` (`src/app/orders/[id]/page.tsx:273`), even though `POST /api/ai/support` explicitly implements a non-AI fallback response. |
| **Address management (`/account`)** | Partially working | Can list and delete addresses on `/account`, **cannot add or edit** them outside `/checkout`. |
| **Profile editing (`/account`)** | Verified working | `PATCH /api/account` updates `name` and `phone`. |
| **Live browser E2E flows** | Not tested | No Playwright tests; Chrome remote debugging unavailable during audit. |

---

## 2. User Journey Continuity Check

Intended journey:  
**Choose goals → Set budget → Get personalized recommendations → Shop → Track consumption → Receive smart restock reminders.**

Actual breaks in continuity:
1. **Guest Landing → Signup → Onboarding → Home:** Hits `<LocationGate />` wall because onboarding skips location selection.
2. **Onboarding → Recommendations:** `preferredCategories` chosen in Step 4 has zero effect on homepage recommendations.
3. **Shop → Cart from Restock:** Adds item with `price: 0`, showing wrong cart subtotal in header.
4. **Shop → Cancel Order → Budget/Restock:** Cancelled orders remain counted in category spend, recent purchases, and restock reminders.
5. **Restock → Notifications:** No notification bell or unread indicator surfaces due reminders passively outside `/` and `/restock`.
6. **Support after placing an order:** Hidden completely whenever `ANTHROPIC_API_KEY` is unset.
