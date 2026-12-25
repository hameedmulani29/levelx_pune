# Zuno — Final Project Status

**Date:** 2026-12-24  
**Repository:** `tezlt-rea-blinkit` (package name `tezly`, brand `Zuno`)  
**Tagline:** *Shop Smarter. Live Better.*

## Product Overview
Zuno is a Gen Z-focused, goal-based AI grocery and lifestyle shopping companion built as a unified full-stack Next.js 15 application. Core journey:

**Choose goals → Set budget → Get personalized recommendations → Shop → Track consumption → Receive smart restock reminders.**

## Final Technology Stack
- **Framework:** Next.js 15.5.4 (App Router), React 19.1, TypeScript (strict)
- **Styling:** Tailwind CSS v4 with centralized tokens in `src/app/globals.css` (`Manrope` font, Forest Green `#245C3A`, Deep Green `#173D2B`, Fresh Lime `#B7F36B`, Soft Mint `#E9F7DF`, Warm Background `#F7F8F2`, Coral `#FF8066`, Lavender `#9385F5` for AI, Yellow `#F6C95B`)
- **Database:** SQLite (`better-sqlite3`), Drizzle ORM (`0.45.4`), SQLite FTS5 (`products_fts` with triggers)
- **Validation:** Zod v4
- **AI:** `@langchain/anthropic`, `@langchain/core`, `@langchain/langgraph` (optional; deterministic SQLite fallback when `ANTHROPIC_API_KEY` is absent)
- **Testing:** Vitest v5 (5 suites, 19 tests)
- **CI:** `.github/workflows/ci.yml` (`typecheck`, `lint`, `test`, `build`)

## Architecture & Completed Features
- **Auth & Sessions (`src/lib/auth.ts`):** Local email/password auth with salted `scrypt` hashing, SHA-256 hashed session tokens in SQLite, HttpOnly `SameSite=Lax` cookies (`zuno_session`), rate limiting, and explicit `DELETE /api/account` account deletion.
- **Landing, Auth & Onboarding:** 9-section landing page (`/` for guests & `/welcome`), redesigned `/login` & `/signup`, and 5-step skippable goal-based onboarding (`/onboarding`).
- **Storefront & Discovery:** Personalized authenticated homepage (`/`), FTS5 search with sort/price/stock/offer filters (`/s`), category browsing (`/cn/[slug]/[subId]`), product details (`/p/[id]`), and cart drawer with live budget impact.
- **AI Assistant:** Full-page `/assistant` + slide-over drawer sharing `ChatBox`, persistent `GET/DELETE /api/ai/history`, verified SQLite catalog recommendation cards with explicit user **ADD** confirmation, and deterministic fallback mode.
- **Budget Management (`/budget`):** Deterministic weekly/monthly budget, spent, remaining, utilization %, optional category budgets, savings target, and recent purchases from real orders.
- **Smart Replenishment (`/restock`):** Purchase logging on atomic checkout, honest confidence badges (`Initial estimate`, `From past orders`, `Your schedule`), snooze, dismiss, disable/enable, and custom day cycles.
- **Checkout & Orders:** 15-min payment session, atomic SQLite transaction with stock decrement & restock-on-cancel, demo payment environment, filterable `/orders` history, live simulated `/orders/[id]` tracking, and authenticated support agent.

## Environment Variables (Names Only)
- `DATABASE_PATH` (optional, default `./data/zuno.db`)
- `ANTHROPIC_API_KEY` (optional; enables Claude LangGraph agents)
- `AI_MODEL` (optional, default `claude-opus-5-5`)
- `ORDER_SIM_SECONDS` (optional, default `30`)

## Deployment Requirements
SQLite writes to the local filesystem (`DATABASE_PATH`). Deploy to a **persistent-volume host** (Railway, Fly.io, Render Disk, or VPS/Docker) with scheduled online SQLite backups, or migrate Drizzle to Turso/LibSQL for serverless deployments. Do **not** deploy local SQLite to ephemeral serverless filesystems.

## Production Readiness Assessment
**Ready for staging / portfolio / pilot demo — NOT yet ready for real-money public launch** until the following engineering items are completed:
1. Real payment gateway integration (currently simulated demo checkout).
2. Strict `Origin` CSRF middleware + multi-instance rate limiter (currently in-memory).
3. Password reset / email verification flow.
4. Real product photography CDN assets (currently emoji placeholders).
5. Live browser E2E verification (Playwright) across desktop, tablet, and mobile viewports.
6. Persistent-volume deployment with automated SQLite backup job + `npm audit` vulnerability triage.
