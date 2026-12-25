# Zuno — Your goals. Your basket. Your budget.

A Gen Z-focused, goal-based AI grocery and lifestyle shopping companion built with **Next.js 15 App Router**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **SQLite (`better-sqlite3`)**, **Drizzle ORM**, **SQLite FTS5**, and **LangChain / LangGraph**.

> Working package name in `package.json` is `tezly`. Customer-facing brand is configured via `APP_NAME` in `src/lib/config.ts` (`Zuno`).

## Key Features

- **Goal-based onboarding (`/onboarding`):** Multi-select from 9 lifestyle goals, optional dietary/allergy preferences, shopping frequency, and budget.
- **Personalized homepage (`/`):** Greeting, motivational nudge, active goals, remaining budget, due restock reminders, goal-matched recommendations, affordable picks under ₹99, quick meals, recently purchased items, and category rails.
- **Catalog & FTS5 search (`/s`, `/cn/[slug]/[subId]`, `/p/[id]`):** Haversine dark-store lookup, live stock & prices, SQLite FTS5 BM25 search with LIKE fallback, and client-side sort/filter controls.
- **Budget tracker (`/budget`):** Deterministic weekly/monthly budget, spent, remaining, % used, category spending breakdown, recent purchases, and savings target.
- **Smart replenishment (`/restock`):** Tracks purchased items with honest `initial_estimate` / `history` / `user` override cycles, snooze, dismiss, disable, and one-tap add to basket.
- **AI shopping & support assistant:** Optional Claude-powered LangGraph agents (`ANTHROPIC_API_KEY`) with a deterministic SQLite-grounded fallback when no API key is configured. Never invents products, prices, or inventory.
- **Secure local auth (`/login`, `/account`):** `scrypt` password hashing, SHA-256 hashed session tokens in SQLite, HttpOnly `SameSite=Lax` cookie sessions.
- **Atomic checkout & orders (`/checkout`, `/orders`, `/orders/[id]`):** 15-minute payment session, atomic SQLite transaction with stock decrement/restock on cancel, and simulated delivery tracking.

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15.5 (App Router), React 19, TypeScript (strict) |
| Styling | Tailwind CSS v4 (centralized tokens in `src/app/globals.css`) |
| Database | SQLite (`better-sqlite3`), Drizzle ORM, FTS5 |
| Validation | Zod v4 |
| AI | `@langchain/anthropic`, `@langchain/core`, `@langchain/langgraph` (optional) |
| Testing | Vitest v5 |

## Quick Start

```bash
npm install
cp .env.example .env.local     # optional: add ANTHROPIC_API_KEY for Claude agents
npm run db:seed                # initializes & seeds ./data/zuno.db
npm run check:setup            # verifies all 22 SQLite tables + FTS5 index
npm run dev                    # http://localhost:3000
```

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run typecheck` | TypeScript strict check (`tsc --noEmit`) |
| `npm run lint` | ESLint check |
| `npm test` | Run Vitest suite |
| `npm run db:seed` | Seed SQLite catalogue (`--reset` to reseed catalogue) |
| `npm run check:setup` | Verify SQLite tables, FTS5 index, and AI config |

## Documentation

- [Product Requirements](docs/PRODUCT_REQUIREMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [AI System](docs/AI_SYSTEM.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Environment Setup](docs/ENVIRONMENT_SETUP.md)
- [Security](docs/SECURITY.md)
- [Testing](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)

## Important Notes

- Payments, riders, stores, and delivery ETAs are simulated for demo/MVP use.
- SQLite requires **persistent disk storage** in production (do not deploy to ephemeral serverless filesystems without migrating to Turso/LibSQL).
