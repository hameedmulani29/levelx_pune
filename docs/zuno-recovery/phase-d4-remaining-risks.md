# Phase D4 — Remaining Risks & Readiness Assessment

**Project:** Zuno — Shop Smarter. Live Better.  
**Repository:** `tezlt-rea-blinkit`  

## 1. Remaining Technical & Product Risks

| Severity | Risk / Limitation | Impact | Mitigation / Next Step |
|---|---|---|---|
| **High** (prod) | Single-process SQLite + in-memory rate limiter | Cannot scale horizontally across multiple replicas; counters reset on restart | Run single instance in staging; adopt Postgres + Redis before multi-instance public production |
| **High** (prod) | Simulated checkout, payments, stores & riders | No real payment gateway, order fulfillment, or delivery tracking | Integrate real payment provider, webhooks, and fulfillment before taking real orders |
| **Medium** | `0/191` real product photos | Visual polish relies on accurate `<ProductVisual />` icon fallbacks | Source licensed product photography into `public/products/` |
| **Medium** | In-app-only notifications | No email, SMS, WhatsApp, or browser push delivery when app is closed | Add background scheduler + delivery channels in a future phase |
| **Low** | Goal slug rendering when arbitrary ID sent via raw API | Calling `PUT /api/goals` with non-preset `goalId` (e.g. `eat_clean` in QA) displays raw slug chip without crashing | UI uses preset goal IDs (`eat_healthy`, etc.); optionally validate `goalId` against preset list if desired |
| **Low** | `next build` fetches `Manrope` from `fonts.googleapis.com` | Offline CI/build environments fail unless font is cached or vendored | Allow outbound font access during build or vendor local font files |
| **Low** | AI fallback mode without `ANTHROPIC_API_KEY` | Conversational synthesis uses deterministic SQLite search/Q&A instead of Claude | Configure `ANTHROPIC_API_KEY` in staging if LLM responses are desired for demo |
| **Low** | Local staging backup automation | Manual command documented, not yet wired to a host cron | Configure daily host-level WAL-safe backup job during staging provisioning |

## 2. Final Readiness Verdicts

| Target | Verdict | Rationale |
|---|---|---|
| **Local development** | **PASS** | `typecheck`, `lint`, `test` (89/89), `build` (45/45), and SQLite setup all verified clean. |
| **Controlled local demo** | **PASS** | Full 20-step fresh-user journey verified live in Chrome with 0 console errors, 0 failed requests, and 0 overflow across 5 viewports. Clearly fictional data & simulated payments. |
| **Controlled staging deployment** | **CONDITIONAL** | Ready for a **single-process Node.js host with a persistent writable volume**, HTTPS, exact `APP_ORIGIN`, and scheduled WAL-safe backups. Do not deploy to serverless ephemeral FS or multiple replicas. |
| **Public production deployment** | **NOT READY** | Requires real payment/fulfillment integrations, distributed rate limiting, managed database scaling strategy, licensed product imagery, external monitoring, and outbound notification channels. |
