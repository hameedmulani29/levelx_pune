# Phase C3.3 — Remaining Risks & Known Limitations

**Date:** 2026-12-25

## Known Limitations

1. **In-app delivery only (by scope):**
   - Notifications are delivered inside the Zuno app when opened or refreshed. There is no background push, email, SMS, WhatsApp, or cron scheduler in Phase C3.3.
2. **Interactive browser verification not run:**
   - Chrome remote debugging (`DevToolsActivePort`) and Playwright/Puppeteer are unavailable on this host, so visual verification across `390×844`, `768×1024`, `1024×768`, `1280×800`, and `1440×900` could not be executed.
3. **Simulated order transitions trigger on order read:**
   - Order lifecycle notifications for `packing`, `out_for_delivery`, and `delivered` fire idempotently when `getOrder()` advances the simulated order state. Placed and cancelled notifications fire immediately inside their write transactions.
4. **In-memory rate limiter:**
   - Existing `checkRateLimit()` is per-process in-memory (adequate for single-node SQLite deployment).
5. **Reconciliation is pull-based:**
   - Restock and budget notifications reconcile safely when the user opens the notification bell dropdown or `/notifications` page (`?reconcile=1`), avoiding unnecessary work on unrelated page loads.
