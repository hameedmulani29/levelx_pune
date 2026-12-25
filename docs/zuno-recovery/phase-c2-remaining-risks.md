# Phase C2 — Remaining Risks & Known Limitations

**Date:** 2026-12-25

## Known Limitations

1. **Interactive browser verification not run:**
   - Chrome remote debugging (`DevToolsActivePort`) and Playwright/Puppeteer are not available in this host environment, so visual verification across `390×844`, `768×1024`, `1024×768`, `1280×800`, and `1440×900` could not be executed.
2. **Unchecked-out cart spend omitted:**
   - Cart items live in client state rather than a server-side persisted cart table. Unvalidated client cart totals are intentionally excluded from financial calculations (`uncheckedCartIncluded: false`).
3. **Order-level vs. item-level totals:**
   - `orders.bill.grandTotal` is authoritative for overall committed spending (includes delivery, handling, small-cart, surge fees, tip, donation). `purchase_history` sums `qty * unitPrice` strictly for category breakdowns, so the sum of category bars can be slightly lower than `committedSpending` by the amount of fees/tips. This is explicitly noted in the UI.
4. **Cheaper alternatives matched by subcategory:**
   - Real catalog alternatives in savings suggestions are matched within the same `categoryId` (subcategory) and checked for live stock (`stock > 0`) and strictly lower price. Unit-size normalization (e.g., comparing ₹/100g across 250g vs. 500g packs) is not yet modeled.
5. **Local server timezone for period boundaries:**
   - Period boundaries (`start`, `end`, `localDateKey`) use the Node.js runtime's local timezone. Multi-timezone deployments should store a user timezone preference in a future phase.
6. **In-memory rate limiter:**
   - Existing `checkRateLimit()` is per-process in-memory (adequate for single-node SQLite deployment).
