# Architecture

Zuno is a single **Next.js 15 App Router** application serving React Server Components, Client Components, and JSON API Route Handlers backed by **SQLite (`better-sqlite3`)**, **Drizzle ORM**, and **SQLite FTS5**.

## High-Level Data Flow

```text
Browser (React 19 + localStorage cart `tz_cart_v1`)
  │
  ├── Pages: /, /s, /cn/[slug]/[subId], /p/[id], /checkout, /orders, /orders/[id],
  │          /login, /account, /onboarding, /budget, /restock
  │
  ├── API Routes (`src/app/api/**/route.ts`)
  │     Auth, Storefront, Cart/Checkout, Orders, Addresses, Goals, Budget,
  │     Replenishment, AI (chat, search, substitutes, support), Health
  │
  └── Server Libraries (`src/lib/`)
        auth.ts          scrypt passwords, SHA-256 hashed sessions, HttpOnly cookie
        catalog.ts       Haversine store lookup, FTS5 search, server cart pricing
        orders.ts        Atomic SQLite checkout/cancel transactions, order simulation
        goals.ts         Goal/diet/allergy recommendation engine (SQLite-grounded)
        budget.ts        Deterministic weekly/monthly spend & category breakdown
        replenishment.ts Purchase history logging & restock cycle management
        pricing.ts       Pure fee/bill calculation engine
        orderSim.ts      Elapsed-time simulated delivery stages
        rate-limit.ts    In-memory sliding window limiter
        ai/*             LangChain/LangGraph agents + deterministic fallback
        db/*             better-sqlite3 singleton, Drizzle schema, deterministic seeder
             │
             ▼
      SQLite (`./data/zuno.db`, WAL mode, foreign_keys=ON, FTS5)
```

## Key Architectural Patterns
- **Location decides store & inventory:** `POST /api/location` runs Haversine radius matching (`stores.lat`, `lng`, `radius_m`) and stores the resolved store in the `tz_loc` cookie.
- **Client cart, server pricing:** Cart lines live in browser `localStorage` (`tz_cart_v1` / `tz_cart_extras_v1`). All totals, caps, drops, and fees are computed exclusively server-side via `priceCart()`.
- **Payment session before order:** Checkout creates a 15-minute `payment_sessions` row, then `payAndPlaceOrder()` atomically marks it paid, decrements stock, inserts the order, records `purchase_history`, and updates `restock_items`.
- **No Supabase dependency:** All persistence, auth, search, and user isolation run locally via SQLite + explicit `currentUser()` checks.
