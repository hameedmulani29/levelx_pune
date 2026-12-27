# Zuno — Shop Smarter. Live Better.

An AI-powered, goal-based smart shopping companion that helps users make intentional everyday purchasing decisions through personalized recommendations, deterministic budget intelligence, smart restock predictions, and context-aware AI assistance.

<p>
  <img src="https://img.shields.io/badge/Next.js-15.5.31-173D2B?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 15.5.31" />
  <img src="https://img.shields.io/badge/React-19.1.0-245C3A?style=flat-square&logo=react&logoColor=white" alt="React 19.1.0" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-173D2B?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript Strict" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-245C3A?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/SQLite-better--sqlite3_%2B_FTS5-173D2B?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Drizzle_ORM-0.45.4-245C3A?style=flat-square" alt="Drizzle ORM" />
</p>

![Zuno personalized homepage showing goal chips, budget snapshot, and grounded product recommendations](submission/screenshots/app-home-1440x900.jpg)

---

## Project Overview

Conventional quick-commerce apps optimize primarily for speed and impulse purchasing — rarely considering a shopper's personal health goals, monthly budget ceiling, or actual repeat purchase rhythm.

**Zuno** is a shopping companion that understands user goals, shopping preferences, and budget constraints to make everyday purchasing decisions more personalized and intelligent. Inspired by modern quick-commerce workflows, it unifies catalog discovery, server-validated checkout, budget analytics, replenishment estimates, in-app notifications, and persistent AI shopping conversations in a single full-stack Next.js application.

## Problem Statement

Everyday shoppers commonly encounter:
- **Unplanned purchases** triggered by generic promotional carousels detached from personal goals.
- **Difficulty maintaining budgets** when spending is fragmented across frequent small orders.
- **Repetitive product discovery** without transparent explanations of *why* an item fits.
- **Forgetting replenishment timing** for regularly bought household staples.
- **Opaque or ungrounded AI chat** that loses conversation context or invents prices and availability.

Zuno addresses these areas deterministically using real SQLite store inventory, order history, and explicit user preferences.

---

## Key Features

| Feature | What It Does |
|---|---|
| **User Authentication** | Signup, login, logout, and protected routes backed by `scrypt` password hashing and SHA-256-hashed SQLite sessions in `HttpOnly` cookies. |
| **Personalized Onboarding & Goals** | Multi-step `/onboarding` capturing lifestyle goals, optional diet/allergy preferences, shopping frequency, weekly/monthly budget, and delivery location. |
| **Product Catalog & Categories** | 191 products, 208 pack-size variants, 36 fictional brands, 14 top categories, and 35 subcategories across 4 simulated dark stores. |
| **Search & Filtering** | SQLite FTS5 BM25 full-text search with parameterized `LIKE` fallback, price-range tabs, and sorting (`/s`, `/cn/[slug]/[subId]`). |
| **Product Details & Variants** | Live store-scoped pack sizes, stock status, pricing, and similar-product rails (`/p/[id]`). |
| **Smart Recommendations** | Rule-based weighted scoring grounded in live inventory with plain-language explanations on every card. |
| **Cart Management** | Persistent client basket backed by live server-side bill calculation (`/api/cart/price`) covering fees, caps, tips, and budget impact. |
| **Simulated Checkout** | 15-minute payment sessions, atomic stock decrement, simulated success/failure payment testing, and clear demo disclosures (`/checkout`). |
| **Order History & Cancellation** | Order tracking with simulated fulfillment stages advanced inside atomic transactions; idempotent cancellation before packing restores stock once (`/orders`, `/orders/[id]`). |
| **Budget Intelligence** | Integer-paise spending analytics, category breakdowns, pace/projections, previous-period comparison, and 70%/90%/100% threshold alerts (`/budget`). |
| **Smart Restock Predictions** | Variant-aware median-interval replenishment estimates distinguishing *Learning*, *Due*, and *Upcoming* states with snooze, disable, and manual cycle overrides (`/restock`). |
| **AI Shopping Assistant** | Optional Claude-powered LangGraph agents (`ANTHROPIC_API_KEY`) with a clearly badged deterministic SQLite-grounded fallback (`/assistant`). |
| **Persistent AI Conversations** | Multi-conversation history scoped strictly to the authenticated user, with live price and stock revalidation on reload. |
| **Recommendation Feedback** | Inline card feedback (*not interested*, *too expensive*, *not relevant*, *already have*, *diet mismatch*) with instant undo and alternative lookup. |
| **Hidden-Product Management** | Review and individually or bulk-restore hidden recommendations while keeping catalog search intact (`/account/hidden-products`). |
| **In-App Notifications** | Canonical categories (`orders`, `budget`, `restock`, `system`) with DB-level deduplication, read/dismiss state, category preferences, and validated IANA timezone boundaries (`/notifications`). |
| **Responsive Interface** | Mobile-first layouts (390px–1440px+), keyboard-accessible `Tabs`/`DropdownMenu`/`Modal`/`Sheet`, skip link, reduced-motion support, and WCAG AA contrast tokens. |
| **Security & API Protections** | CSRF/Origin middleware (fail-closed in production), CSP/HSTS/security headers, 64 KiB JSON body cap, Zod validation, uniform login timing, and sliding-window rate limiting. |

> *Note:* Payments, riders, dark stores, and delivery timelines are simulated for academic/demo use. Notifications are in-app only (no email, SMS, or push).

---

## Screenshots

Genuine captures from the running Zuno application (`submission/screenshots/` — captured at `1440×900` during UI-2 QA, prior to adding the 6 verified studio renders under `public/products/`):

| Personalized Homepage (`/`) | Product Catalog & Search (`/s`) |
| :---: | :---: |
| ![Homepage](submission/screenshots/app-home-1440x900.jpg) | ![Catalog](submission/screenshots/app-shop-1440x900.jpg) |
| **Product Detail (`/p/[id]`)** | **Simulated Checkout (`/checkout`)** |
| ![Product Detail](submission/screenshots/app-product-1440x900.jpg) | ![Checkout](submission/screenshots/app-checkout-1440x900.jpg) |
| **Budget Intelligence (`/budget`)** | **AI Shopping Assistant (`/assistant`)** |
| ![Budget Dashboard](submission/screenshots/app-budget-1440x900.jpg) | ![AI Assistant](submission/screenshots/app-assistant-1440x900.jpg) |
| **Smart Restock (`/restock`)** | **Order History (`/orders`)** |
| ![Smart Restock](submission/screenshots/app-restock-1440x900.jpg) | ![Order History](submission/screenshots/app-orders-1440x900.jpg) |

Additional captures (landing, login, onboarding, order detail, notifications, account, hidden products, and `390×844` mobile views) are available locally in [`submission/screenshots/`](submission/screenshots/).

---

## Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js `15.5.31` (App Router), React `19.1.0`, TypeScript (strict), Tailwind CSS v4 | Server/client rendering, routing, type safety, Manrope design tokens |
| **Backend** | Next.js Route Handlers (Node.js runtime), Zod `4.6.7`, `server-only` | REST APIs, request/query validation, server boundary enforcement |
| **Database** | SQLite (`better-sqlite3` `13.2.0`, WAL mode, FTS5), Drizzle ORM `0.45.4` | Persistent storage, atomic transactions, BM25 full-text search |
| **AI (Optional)** | `@langchain/anthropic` `1.6.6`, `@langchain/core` `1.5.1`, `@langchain/langgraph` `1.7.5` | Optional Claude tool-calling agents; deterministic SQLite fallback when unconfigured |
| **Testing & Tooling** | Vitest `5.1.1`, ESLint `9`, `eslint-config-next` `15.5.31`, `tsx` | Unit/integration/security tests, linting, schema seed & setup scripts |

---

## System Architecture

```mermaid
flowchart TB
    Browser["Browser (Desktop & Mobile)"]
    Middleware["Next.js Middleware (src/middleware.ts)<br/>Origin / CSRF Validation"]
    Pages["App Router Pages (src/app/)<br/>RSC + Client Components (src/components/)"]
    API["API Route Handlers (src/app/api/*)<br/>Zod Validation + Rate Limiting"]
    Auth["Auth & Sessions (src/lib/auth.ts)<br/>scrypt + SHA-256 SQLite Sessions"]
    Recs["Recommendation Engine<br/>(src/lib/recommendations/*)"]
    Finance["Budget & Restock Intelligence<br/>(src/lib/finance/*, src/lib/restock/*)"]
    Orders["Catalog, Pricing & Orders<br/>(src/lib/catalog.ts, orders.ts, pricing.ts)"]
    Notifs["Notifications Service<br/>(src/lib/notifications/index.ts)"]
    AI["AI Assistant (src/lib/ai/*)<br/>LangGraph + Optional Anthropic / Fallback"]
    DB[("SQLite + WAL + FTS5<br/>(data/zuno.db via better-sqlite3 & Drizzle)")]

    Browser --> Middleware
    Middleware --> Pages
    Middleware --> API
    Pages --> Auth
    Pages --> Recs
    Pages --> Finance
    Pages --> Orders
    API --> Auth
    API --> Recs
    API --> Finance
    API --> Orders
    API --> Notifs
    API --> AI
    Auth --> DB
    Recs --> DB
    Finance --> DB
    Orders --> DB
    Notifs --> DB
    AI --> DB
```

---

## Application Workflow

1. **Sign up or log in** (`/signup`, `/login`) with secure cookie-based sessions.
2. **Complete onboarding** (`/onboarding`) to pick goals, optional diet/allergy preferences, budget, frequency, and delivery location.
3. **Explore products** via personalized homepage rails (`/`), category pages (`/cn/[slug]/[subId]`), or FTS5 search (`/s`).
4. **Review explainable picks** grounded in live store stock, with inline hide/undo feedback.
5. **Add products to cart** and adjust quantities using live server-calculated totals (`/api/cart/price`).
6. **Complete simulated checkout** (`/checkout`) with atomic stock decrement and order creation.
7. **Track or cancel orders** (`/orders`, `/orders/[id]`) with single inventory restoration on cancellation.
8. **Monitor budget & restocks** (`/budget`, `/restock`) and receive deduplicated in-app notifications (`/notifications`).
9. **Chat with Zuno AI** (`/assistant`) using persistent, user-isolated conversation history.

---

## Recommendation Intelligence

Zuno's recommendation engine (`src/lib/recommendations/config.ts`) is **deterministic and rule-based** — it does **not** use trained machine-learning models or LLMs to generate scores.

| Signal | Weight | Description |
| :--- | :---: | :--- |
| **Goals** | `30%` | Keyword and suggested-category alignment with selected onboarding goals |
| **Preferred Categories** | `22%` | Alignment with explicitly chosen shopping categories |
| **Budget Fit** | `20%` | Price compatibility with configured budget and remaining balance |
| **Purchase History** | `18%` | Relevance from valid (non-cancelled) past orders and familiar categories |
| **Genuine Discounts** | `10%` | Modest value boost when catalog `MRP > price` (never fabricated) |

Additional controls:
- **In-stock & diet/allergy filtering** before ranking.
- **Category diversity cap** (soft cap of 2 items per top-level category per rail before relaxing).
- **Feedback adjustment layer** (`not_interested`, `irrelevant`, `dietary_mismatch` hard-exclude; `already_purchased`, `prefer_alternative`, `wrong_category`, `too_expensive` apply additive penalties — all reversible via undo or `/account/hidden-products`).

---

## Budget Intelligence

Implemented in `src/lib/finance/*` and `src/lib/budget.ts`:
- **Integer-paise arithmetic** eliminates floating-point rounding drift.
- **Period bounds** evaluated in the user's validated IANA timezone (default `Asia/Kolkata`), supporting Monday-start weekly and calendar monthly windows.
- **Cancelled-order exclusion:** only non-cancelled orders count toward committed spending.
- **Analytics & alerts:** category-level spend share, spending pace/projections (guarded against single-day noise), equivalent previous-period comparison, and deduplicated notifications at **70%** (caution), **90%** (high), and **100%** (exceeded).
- No bank synchronization or external financial-account access is performed.

---

## Smart Restock Intelligence

Implemented in `src/lib/restock/*` and `src/lib/replenishment.ts`:
- Estimates replenishment cycles using the **median interval** (`median_variant_v1`) between valid, non-cancelled repeat purchases per product/variant.
- Assigns transparent confidence states based on interval count and spread (single-purchase items stay honestly labelled as **Learning**; due-soon threshold is 3 days).
- Supports manual cycle overrides (`1–365` days), snooze, dismiss, and disable controls alongside live store price and stock availability.
- *Disclosure:* Predictions estimate past purchase intervals and do **not** directly measure physical household consumption.

---

## AI Shopping Assistant

Implemented in `src/lib/ai/*`:
- **Optional LLM mode:** Uses LangGraph + Anthropic Claude (`@langchain/anthropic`) when `ANTHROPIC_API_KEY` is configured server-side.
- **Deterministic fallback mode:** When `ANTHROPIC_API_KEY` is absent, Zuno runs a clearly badged SQLite-grounded fallback covering search, budget Q&A, restock Q&A, meal planning, and order-status lookup. Not every response comes from an external LLM.
- **Grounding & persistence:** Conversations persist in `ai_conversations` / `ai_messages` strictly scoped by `user_id`. Persisted product snapshots are verified against real SQLite IDs on write (`sanitizeProductSnapshots`) and re-validated against live store prices and stock on read (`rehydrateSnapshots`).
- **Support tool guards:** Order support (`src/lib/ai/support-agent.ts`) enforces strict Zod bounds and server-side refund caps.

---

## Security

Key implemented controls (see internal Phase G reports for details):
- **Password hashing:** `crypto.scryptSync` with 16-byte random per-user salt, `crypto.timingSafeEqual`, and dummy `scrypt` verification on unknown emails to resist timing enumeration.
- **Sessions & cookies:** 32-byte random opaque tokens stored as SHA-256 hashes in SQLite with 30-day expiry; `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- **CSRF / Origin validation:** `src/middleware.ts` validates `Origin`/`Referer`/`Sec-Fetch-Site` on unsafe `/api/*` methods and fails closed in production when `APP_ORIGIN` is unset.
- **Headers & transport:** CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, production `HSTS`, and `Cache-Control: no-store` on `/api/*`.
- **Input, body & rate protection:** Zod validation on bodies and query params (including `/api/search` `offset`), 64 KiB JSON body cap (`413`), sanitized `tz_loc` cookie parsing, open-redirect sanitization (`sanitizeInternalNextPath`), sanitized error responses, and sliding-window rate limiting.
- **Data isolation & startup validation:** User-scoped DB queries across all protected APIs; `src/instrumentation.ts` runs `validateServerEnv()` on Node startup without logging secret values.
- **Dependency status:** `next` and `eslint-config-next` patched to `15.5.31` (eliminating 38 direct Next.js advisories), and `sharp`, `cross-spawn`, and `minimatch` updated cleanly (**0 critical** and **0 dev-only** vulnerabilities). One transitive **high** build-time `postcss@8.4.31` advisory nested inside `next@15.5.31` remains (not reachable at runtime; upstream fix requires major `next@16.5.3`).

*Disclaimer:* Zuno has not undergone an independent third-party penetration test.

---

## Installation and Local Setup

Prerequisites: **Node.js 20+ (LTS)** and **npm**.

```bash
# 1. Clone the repository
git clone https://github.com/nxtwaveacademy/tezlt-rea-blinkit.git
cd tezlt-rea-blinkit

# 2. Install dependencies from package-lock.json
npm ci

# 3. Create local environment file (never commit .env.local)
cp .env.example .env.local

# 4. Initialize and seed SQLite database (idempotent)
npm run db:seed
npm run check:setup

# 5. Start the development server
npm run dev
```

Open **`http://localhost:5555`** in your browser. Health check: **`http://localhost:5555/api/health`**.

---

## Environment Variables

Schema validated by `src/lib/env.ts` (see [`.env.example`](.env.example); never commit `.env.local` or secrets):

| Variable | Purpose | Required |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime mode (`development` / `test` / `production`) | Default `development` |
| `DATABASE_PATH` | Path to persistent SQLite file (default `./data/zuno.db`) | Recommended in prod |
| `APP_ORIGIN` | Exact app origin URL for CSRF allowlist (e.g., `https://your-domain.com`) | **Required in prod** |
| `ALLOWED_ORIGINS` | Optional comma-separated additional allowed origins | Optional |
| `NEXT_PUBLIC_APP_URL` | Optional public URL (also added to Origin allowlist; non-secret) | Optional |
| `ORDER_SIM_SECONDS` | Seconds per simulated delivery stage (default `30`) | Optional |
| `ANTHROPIC_API_KEY` | Enables Claude-powered LangGraph agents (omit when unused — do not set empty string) | Optional |
| `AI_MODEL` | Optional Anthropic model identifier override | Optional |
| `INTERNAL_API_TOKEN` | Optional shared secret (min 16 chars) for server-to-server requests | Optional |

---

## Production Build and Deployment

```bash
npm run typecheck    # TypeScript strict check (tsc --noEmit)
npm run lint         # ESLint check
npm test             # Full Vitest suite
npm run build        # Production build
npm run start        # Start production server on port 5555
```

**Deployment requirements:**
- Requires a **single-instance Node.js host with a persistent writable disk/volume** (e.g., Render with Persistent Disk, Railway with Volume, Fly.io with Volume, or Docker/VPS) because `better-sqlite3` writes to local disk.
- Standard ephemeral serverless filesystems (e.g., standalone Vercel/Netlify serverless functions) are **unsuitable** for the current SQLite architecture.
- Configure HTTPS, set `APP_ORIGIN` and `DATABASE_PATH`, strip spoofed `X-Forwarded-For` headers at the reverse proxy, and schedule online SQLite backups (`sqlite3 /data/zuno.db ".backup ..."`).

See the local guide at `submission/deployment-instructions.md` for full Render, Vercel caveat paths, and backup instructions.

---

## Testing and Verification

Verified results (27 December 2026, on `next@15.5.31`):
- `npm run typecheck`: **PASS** (exit `0`)
- `npm run lint`: **PASS** (exit `0`)
- `npm test`: **PASS** — **17/17 test files, 105/105 tests passing** (unit, integration, notification migration, recommendation, finance, restock, AI persistence, and security regression tests)
- `npm run build`: **PASS** — Next.js `15.5.31`, **44/44 static pages generated**, Middleware `59.9 kB`
- Isolated end-to-end core journey QA (`data/zuno.db` backup copy): **12/12 PASS** (auth, onboarding, search/detail/cart, recommendations, simulated checkout/cancel/stock restore, budget, restock, notifications, AI deterministic fallback + persistence, feedback/restore, DB integrity, FK check)

*Note:* These automated and isolated QA checks do not constitute an independent production certification. Existing-account (`abc@gmail.com`) real-password login requires manual owner verification.

---

## Current Limitations

- **Simulated commerce:** Payments, dark stores, riders, and delivery ETAs are simulated.
- **Notifications:** In-app only (no email, SMS, or push notifications).
- **Auth integrations:** No email verification or password-reset workflow (no email provider configured).
- **Product imagery:** **6/191** catalog products have verified local studio renders (`public/products/*.jpg`); the remaining **185/191** use accurate product-specific fallback icons (`resolveProductEmoji`).
- **Single-instance architecture:** SQLite and the in-memory rate limiter are not suited for multi-replica horizontal scaling.
- **Dependency advisory:** One nested build-time `postcss@8.4.31` high advisory under `next@15.5.31` remains unresolved (not reachable at runtime; upstream fix requires major `next@16.5.3`).
- **Deployment status:** No public cloud deployment is currently live; local production demo instructions are verified on port `5555`.

---

## Future Improvements

- Real payment gateway integration (e.g., Razorpay/Stripe).
- Real delivery/fulfillment integration and order tracking.
- Email provider integration for account verification, password recovery, and external notifications.
- Studio/licensed product photography for the remaining 185 catalog items.
- Distributed rate limiting (e.g., Redis) and PostgreSQL or Turso/LibSQL for multi-instance horizontal scaling.
- Dedicated Next.js 16 migration evaluation to resolve the nested build-time PostCSS advisory.
- Managed vector retrieval / advanced personalization if justified by scale.
- Public cloud deployment on persistent hosting.

---

## Repository Structure

```text
.
├── public/
│   ├── products/            # 6 verified local studio product renders
│   ├── zuno-logo.png        # Wordmark logo
│   └── zuno-mark.png        # Compact icon mark
├── scripts/
│   ├── catalog-data.ts      # Deterministic catalog seed definitions
│   ├── check-setup.ts       # SQLite table & FTS5 setup verifier
│   └── seed.ts              # Idempotent catalog seeder
├── src/
│   ├── app/                 # App Router pages & REST API route handlers (src/app/api/*)
│   ├── components/          # Shared UI primitives, cards, sheets, chat, nav & shell
│   ├── lib/
│   │   ├── ai/              # LangGraph agents, deterministic fallback & conversation memory
│   │   ├── db/              # Drizzle schema, SQLite connection, idempotent migrations & seeder
│   │   ├── finance/         # Integer-paise budget analytics & period bounds
│   │   ├── notifications/   # Canonical notification service & preferences
│   │   ├── recommendations/ # Weighted scoring engine, feedback & alternatives
│   │   └── restock/         # Median-interval restock predictor
│   ├── instrumentation.ts   # Node startup environment validator
│   └── middleware.ts        # CSRF / Origin validation middleware
├── .env.example             # Environment variable template (no real secrets)
├── next.config.ts           # Security headers (CSP, HSTS, etc.) & image/external config
├── package.json             # Scripts and dependencies
└── vitest.config.mts        # Test configuration
```

---

## Academic Project Information

Suitable for **B.Tech Computer Science** evaluation, Zuno showcases applied full-stack engineering across:
- Full-stack Next.js App Router architecture with strict TypeScript.
- Relational SQLite database modeling, FTS5 full-text indexing, WAL concurrency, and safe idempotent table-rebuild migrations.
- Deterministic multi-factor recommendation scoring and reversible user-feedback loops.
- Integer-paise budget intelligence with timezone-aware period accounting.
- Variant-aware purchase-interval restock prediction with transparent confidence states.
- Context-aware AI assistant integration with live catalog revalidation and deterministic fallback.
- Practical web security hardening (hashing, session hygiene, CSRF/Origin checks, CSP/HSTS, rate limiting, and input validation).

---

## License and Contribution

No license file is currently present in this repository; all rights remain reserved by the project owner(s) unless a license is explicitly added.

To contribute locally, fork the repository, create a feature branch, run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`, and open a pull request with clear test evidence.

---

## Repository Links

- **GitHub:** https://github.com/nxtwaveacademy/tezlt-rea-blinkit
