# Phase C3.5 — Preflight Audit: Cross-Phase Browser QA & Integration Hardening

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (existing Phase A, B, C1, C2, C3.1, C3.2, C3.3, and C3.4 changes preserved intact)

## 1. Environment & Safety Check

- **Installed browsers discovered:**
  - `C:\Program Files\Google\Chrome\Application\chrome.exe`
  - `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`
- **Playwright / Puppeteer:** Not installed in `package.json` or `%LOCALAPPDATA%\ms-playwright`.
- **Browser automation approach:** Launch isolated headless Chrome (`--headless=new --remote-debugging-port=9222 --user-data-dir=<scratch>`) and drive it directly over the Chrome DevTools Protocol (CDP) using Node.js v26 built-in `WebSocket`. Zero changes to `package.json`, `package-lock.json`, or the user's Chrome profile.
- **Database isolation:** `src/lib/db/index.ts` respects `process.env.DATABASE_PATH`. Live QA runs strictly against a temporary SQLite copy (`scratch/qa-zuno.db`), leaving `data/zuno.db` completely untouched.
- **Startup commands:** `npm run build` followed by `npx next start -p 3100` (with `DATABASE_PATH` pointing to the isolated QA copy).
- **Existing test suite baseline:** 13/13 test files, **84/84 tests passing**; `typecheck`, `lint`, and `next build` (44/44 routes) green prior to C3.5.

## 2. QA Scope

- Responsive viewports: `390×844`, `768×1024`, `1024×768`, `1280×800`, `1440×900`.
- End-to-end live verification of:
  1. Guest landing page, signup, onboarding, location selection, logout.
  2. Search, category browse, product detail, cart pricing, simulated checkout, order detail, order cancellation & stock restoration.
  3. Personalized recommendations, explanations, feedback submission, score adjustment, undo, alternatives discovery, cross-user isolation.
  4. Budget intelligence page, settings, spending math, cancelled-order exclusion, warnings, projections.
  5. AI assistant deterministic fallback, multi-conversation persistence, reload, switching, follow-ups, feedback tool.
  6. Smart restock statuses (`learning`, `due_soon`, `overdue`, `unavailable`), live price revalidation, manual override.
  7. Notifications bell, `/notifications` center, read/dismiss, preferences, deduplication, timezone boundaries.
  8. Console errors, failed network requests, horizontal overflow, keyboard focus & Escape behavior.
