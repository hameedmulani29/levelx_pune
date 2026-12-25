# Zuno — Phase B Remaining Risks & Out-of-Scope Items

**Date:** 2026-12-25

## 1. Interactive Browser Verification Pending

- Chrome remote debugging is not active on this machine (`DevToolsActivePort` ENOENT), so visual inspection across the 5 target viewports (`390×844`, `768×1024`, `1024×768`, `1280×800`, `1440×900`), live Sheet focus-trap tabbing, and SearchBox arrow-key interaction were verified in code and automated build/lint/typecheck/unit checks rather than an interactive Chrome session.

## 2. Known Phase C / D Items (Intentionally Deferred)

- **`preferredCategories` in recommendation engine:** Preserved verbatim during onboarding, not yet used for recommendation scoring (Phase C).
- **Search pagination & server-side filtering:** `/api/search` returns up to 24 results with client-side sort/filter controls; server-side pagination and advanced filtering remain deferred.
- **AI conversation persistence, notifications, payment gateway, product photography:** Out of scope for Phase B.
- **Rate limiter & production `APP_ORIGIN`:** Carried over from Phase A (`phase-a-remaining-risks.md`).
