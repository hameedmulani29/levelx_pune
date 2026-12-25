# Phase C3.2 — Remaining Risks & Known Limitations

**Date:** 2026-12-25

## Known Limitations

1. **Interactive browser verification not run:**
   - Chrome remote debugging (`DevToolsActivePort`) and Playwright/Puppeteer are unavailable on this host, so visual verification across `390×844`, `768×1024`, `1024×768`, `1280×800`, and `1440×900` could not be executed.
2. **Estimates purchasing intervals, not literal household consumption:**
   - Inter-purchase gaps reflect *when the user reordered*, which may differ from actual depletion (e.g., buying elsewhere or pausing usage). Copy and metadata state this honestly.
3. **No cross-variant pack-size normalization:**
   - `500 g` and `1 kg` variants are intentionally kept separate rather than naively combined, which avoids misleading intervals but spreads history across variants when a shopper switches pack sizes.
4. **No manual "add product to restock list before purchase" UI:**
   - Users can adjust cycles (`overrideDays`), snooze, dismiss, and disable any item in their history. Adding an arbitrary unpurchased product manually is not added in this phase.
5. **Local server timezone for day boundaries:**
   - `localDaysBetween()` uses Node.js local midnight. Multi-timezone deployments should store a user timezone preference in a later phase.
6. **Legacy `replenishment.ts` reminders retained for backward compatibility:**
   - `GET /api/replenishment` returns both `predictions` (strictly `delivered`, median, variant-grouped) and legacy `reminders` (used by Phase A cancellation tests and homepage `Running low?` rail).
