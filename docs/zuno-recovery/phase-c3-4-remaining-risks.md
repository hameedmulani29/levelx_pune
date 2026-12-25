# Phase C3.4 — Remaining Risks & Known Limitations

**Date:** 2026-12-25

## Known Limitations

1. **Interactive browser verification not run:**
   - Chrome remote debugging (`DevToolsActivePort`) and Playwright/Puppeteer are unavailable on this host, so visual verification across `390×844`, `768×1024`, `1024×768`, `1280×800`, and `1440×900` could not be executed.
2. **Feedback is deterministic rule-based, not ML:**
   - Adjustments use transparent, configurable penalties per user rather than collaborative filtering or cross-user profiling (intentionally out of scope).
3. **No dedicated "Manage hidden products" settings page yet:**
   - Users can immediately click **Undo** on the card after giving feedback or call `DELETE /api/recommendations/feedback?productId=...`. A dedicated feedback management list inside `/account` can be added in a future phase.
4. **Feedback UI enabled on homepage personalized rails only:**
   - Search and category browse pages keep clean cards without feedback triggers to avoid clutter.
