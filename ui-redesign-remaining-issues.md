# Zuno UI/UX Redesign — Remaining Issues

**Date:** 2026-12-25

## 1. Not completed in this pass

1. **Authenticated UI walkthrough.** Signed-in screens (`/onboarding` with data, home, shop, product detail, assistant, budget, restock, checkout, orders, notifications, profile, hidden products) were not browser-verified with a real session. Only guest landing and login were screenshot-reviewed.
2. **Full viewport matrix.** Screenshots were reviewed only at 1440 × 900 and 390 × 844. The 768 × 1024, 1024 × 768 and 1280 × 800 viewports remain unverified visually.
3. **Interactive regression run.** Cart add/quantity, checkout simulation, cancellation, feedback, restock controls, notification actions, profile edits and order polling were not clicked through in a browser.
4. **Reference images.** The eight external reference image URLs from the brief were not opened; the work used the written brief and the existing Zuno design tokens.
5. **Product photography.** The catalog still has no verified photography for most of the 191 products. `ProductVisual` keeps the honest product-accurate fallback icon on a neutral surface. Adding verified, licensed photos for each pack size is a content task that requires real assets.
6. **Remaining emoji in data layer.** `goals-config.ts` still exposes an `icon` emoji field for compatibility, and product/order/cart data still carries emoji for `ProductVisual`. UI chrome no longer renders goal emoji directly.
7. **Legacy internal identifiers.** `package.json` name remains `tezly`, cookies/localStorage keys remain `tz_*` for backward compatibility, and internal docs still use the old working name. No customer-facing Tezly branding was found in rendered pages after the CSS comment fix.
8. **Dependency decision.** `lucide-react` was not installed; a small in-repo icon set was added instead to avoid a new dependency. If the team prefers the official Lucide package, `src/components/icons.tsx` can be swapped behind the same `Icon` API.
9. **Auth pages.** Login and signup keep the existing single-card layout inside the global header; a split marketing/auth layout was not introduced because it would change page structure without a functional requirement.
10. **Footer and legal copy.** “Privacy and terms are pending production legal review” remains as an honest placeholder; no legal text was invented.
11. **Accessibility audit.** No automated or manual screen-reader/keyboard audit was performed after the product-card and modal changes.

## 2. Suggested next verification steps

1. Sign in with a seeded account and capture all authenticated routes at the five required viewports.
2. Exercise cart, checkout simulation, cancellation, restock and feedback actions once in the browser.
3. Add verified product photos to `VERIFIED_PRODUCT_IMAGES` as assets become available.
4. Run an accessibility check (keyboard tab order, focus states, contrast) on the redesigned product card, landing nav and mobile bottom nav.
