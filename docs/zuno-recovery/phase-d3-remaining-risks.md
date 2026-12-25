# Phase D3 — Remaining Risks & Known Limitations

**Date:** 2026-12-25

## Known Limitations

1. **Duplicate brand mark on `/onboarding`:**
   - The app header renders the Zuno logo and `/onboarding` renders a centered `<BrandMark size="sm" />` directly above the step badge. Cosmetic only; does not affect usability.
2. **Duplicate `"Skip optional steps →"` and `"Skip"` buttons on Steps 2 and 4:**
   - Both buttons are clear, but future polish could label them `"Skip all →"` and `"Next step"` for even crisper distinction.
3. **No persisted dismissal tracking for inline tips:**
   - Inline contextual guidance is kept lightweight and non-intrusive (zero modal popups or forced tutorials), so no dismissal table/column was needed.
4. **Honest Assessment:**
   - A first-time user **can** understand Zuno's value within seconds, sign up, skip optional preferences cleanly to pick a supported delivery area, complete onboarding, and land on a genuinely personalized, explainable homepage without assistance.
