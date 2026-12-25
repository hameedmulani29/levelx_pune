# Zuno — Executive Summary (Product Reality Audit)

**Audit Date:** 2026-12-24  
**Repository:** `d:\LevelX-PUNE\tezlt-rea-blinkit` (package name still `tezly`, customer brand `Zuno`)  
**Scope:** Static code audit across all routes, components, API handlers, Drizzle/SQLite schema, AI agents, config, and unit tests.  
**Live Browser Status:** **Not tested.** Attempted to launch `npm run dev` and inspect `http://localhost:3000` via Chrome DevTools, but Chrome remote debugging was unavailable (`ENOENT: C:\Users\ASUS\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). All visual/UX observations below come from static inspection of JSX, Tailwind classes, CSS tokens, and layout hierarchy — **no rendered screenshots were claimed or inspected**.

---

## 1. Bottom-Line Reality

Zuno today is a **functional, SQLite-backed quick-commerce prototype with a first pass of goal/budget/restock features**, NOT yet a cohesive, polished Gen Z consumer SaaS companion.

- **What actually works well (verified statically + automated checks):**
  - TypeScript (`tsc --noEmit`), ESLint (`eslint`), and Vitest (**5 suites, 19 tests**) all pass.
  - Database setup (`npx tsx scripts/check-setup.ts`) confirms a healthy seeded SQLite DB (`data/zuno.db`): 4 stores, 49 categories, 191 products, 208 variants, 790 inventory rows, 1 pricing rule, 8 riders, 191 FTS5 indexed rows.
  - Core e-commerce plumbing is real: Haversine store lookup, FTS5 search + LIKE fallback, server-side cart pricing, atomic checkout transaction with double-spend guard (`status = 'open'`), simulated live order tracking, and cancel-before-packing with inventory restock.
  - Zero Supabase dependencies remain; local salted `scrypt` + SHA-256 cookie sessions (`zuno_session`) are implemented cleanly.

- **What makes it feel far from the intended Zuno experience:**
  1. **No real product photography** — every single product card, detail page, and category tile renders an emoji placeholder.
  2. **AI is running in deterministic keyword-matching fallback mode** (`ANTHROPIC_API_KEY` is empty in `.env.local`). Worse, the fallback has concrete bugs (dead prompt phrase mismatch, only checks substitutes for `cart[0]`, doesn't persist product cards in chat history).
  3. **Duplicate header/navigation on the guest landing page** — `RootLayout` wraps `LandingPage` inside the full app `<Header />` (search, location, Login, Cart) while `LandingPage` renders its own `<nav>` right beneath it.
  4. **Tablet navigation gap (`768px–1279px`)** — desktop nav is `hidden xl:flex`, mobile nav is `md:hidden`, leaving tablet users with zero direct links to Shop, Budget, Restock, or Orders.
  5. **Real data-integrity & UX bugs in core flows** — cancelling an order does **not** revert `purchase_history` or `restock_items`; `budget.spent` (`grandTotal`) doesn't reconcile with `categorySpend` (`qty * unitPrice`); `restock` adds items to cart with `price: 0`; `orders/[id]` hides support chat when `!aiEnabled` even though the API route supports fallback responses; `preferredCategories` from onboarding is never used in recommendations.
  6. **Design-system drift** — `docs/DESIGN_SYSTEM.md` still describes an older palette (`#0D6E4E` + `Inter`), while `src/app/globals.css` implements `#245C3A` + `Manrope` + `#B7F36B` + `#9385F5`. Meanwhile `blocks.tsx` (`AiPromo`) renders AI in green instead of the AI-reserved Lavender token.
  7. **Demo/incomplete SaaS fundamentals** — no password reset, no email verification, no change-password UI, no Origin/CSRF check (`src/middleware.ts` is a no-op), no real payment gateway, and **113 uncommitted git changes**.

---

## 2. Overall Readiness Scores (Evidence-Based, 0–100)

| # | Area | Visual Completion | Functional Completion | Overall Status |
|---|---|---:|---:|---|
| 1 | Brand Identity & Global Design System | 58 | 62 | Partially working |
| 2 | Landing Page (`/` guest, `/welcome`) | 48 | 55 | Partially working |
| 3 | Authentication & Onboarding (`/login`, `/signup`, `/onboarding`) | 65 | 60 | Partially working |
| 4 | Personalized Homepage (`/` with location) | 55 | 60 | Partially working |
| 5 | Product Discovery & Recommendations (`/s`, `/cn/[slug]/[subId]`) | 45 | 68 | Partially working |
| 6 | Product Details & Cart (`/p/[id]`, `CartDrawer`) | 50 | 72 | Partially working |
| 7 | AI Shopping Assistant (`/assistant`, `ShoppingAssistant` drawer) | 60 | 42 | Partially working |
| 8 | Budget Dashboard (`/budget`) | 60 | 64 | Partially working |
| 9 | Smart Restock Reminders (`/restock`) | 55 | 52 | Partially working |
| 10 | Checkout & Orders (`/checkout`, `/orders`, `/orders/[id]`) | 60 | 66 | Partially working |
| 11 | Profile & Settings (`/account`) | 58 | 48 | Partially working |
| — | **Weighted Product Average** | **56 / 100** | **59 / 100** | **Staging prototype — NOT launch-ready** |

> **Honest Verdict:** Previous phase docs (`docs/phase-5-final-ui-ux-report.md`, `docs/final-project-status.md`) present the app as broadly complete. In reality, Zuno is roughly **56% visually complete** (static code assessment) and **59% functionally complete** toward the intended trustworthy Gen Z AI lifestyle-shopping SaaS product. Live browser verification remains **untested**.

---

## 3. Top 5 Blockers to Fix First

1. **Data integrity on order cancellation (`src/lib/orders.ts`):** `cancelOrder()` restocks inventory but leaves cancelled items in `purchase_history` and `restock_items`, corrupting `/budget` category spend and `/restock` reminders.
2. **Inventory oversell race (`src/lib/orders.ts`):** `UPDATE inventory SET stock = MAX(0, stock - ?)` does not guard `AND stock >= ?`.
3. **Broken UX on guest Landing Page & tablet viewports (`src/app/layout.tsx`, `src/components/header.tsx`, `src/components/landing-page.tsx`):** Duplicate stacked navbars on landing page; missing primary nav links between `768px` and `1279px`.
4. **Dead / broken user-facing features (`src/app/orders/[id]/page.tsx`, `src/lib/ai/shopping-agent.ts`, `src/app/restock/page.tsx`, `src/lib/goals.ts`):** Hidden support button when `!aiEnabled`, broken `"recent purchases"` prompt match in deterministic AI, lost product cards on chat reload, `price: 0` cart adds from Restock, unused `preferredCategories`, and unused `in_app_notifications` table.
5. **Security & SaaS baseline (`src/middleware.ts`, `src/lib/rate-limit.ts`, `src/app/api/auth/*`):** No-op middleware with zero Origin/CSRF protection, unbounded in-memory rate-limit map, no password reset/change flow, and 113 uncommitted git files.

---

## 4. Deliverable Index

1. `01-executive-summary.md` — Overall verdict, scores, and top blockers (this file).
2. `02-page-by-page-audit.md` — Every route and page inspected with exact file paths.
3. `03-visual-ux-audit.md` — Design tokens, layout, hierarchy, responsiveness, accessibility, and drift.
4. `04-functional-audit.md` — End-to-end functional status (working, partial, broken, missing, not tested).
5. `05-technical-audit.md` — Architecture, API routes, DB schema, user isolation, security, tests.
6. `06-feature-completion-matrix.md` — Detailed Visual vs Functional matrix across all 11 areas.
7. `07-priority-issues.md` — Prioritized issue register (`Critical`, `High`, `Medium`, `Low`).
8. `08-recovery-roadmap.md` — Evidence-based phased recovery plan preserving SQLite and working code.
