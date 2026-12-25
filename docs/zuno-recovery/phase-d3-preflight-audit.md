# Phase D3 — Preflight Audit: First-Time User Experience & Onboarding Polish

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (Phases A, B, C1, C2, C3.1–C3.5.1, D1, and D2 preserved intact)

## 1. Existing Journey Audited

| Step | File | Current Quality & Findings |
|---|---|---|
| Landing Page | `src/components/landing-page.tsx` | **Strong.** Clear headline (`Shop smarter. Live better.`), single primary CTA (`Get Started`), in-page anchor nav, goal cards, 4-step how-it-works, 6 honest feature cards, and an explicitly labeled *"Illustrative preview"* basket card. Zero fake testimonials, counts, or ratings. |
| Signup / Login | `src/components/auth-screen.tsx` | **Strong.** Mode switcher (`Log in` / `Sign up`), optional name on signup, password visibility toggle, 8-char guidance, confirm-password validation, accessible labels, `needsOnboarding` redirect to `/onboarding`, scrypt + HttpOnly session + CSRF preserved. |
| 6-Step Onboarding | `src/app/onboarding/page.tsx` | **Good, minor friction.** Steps: (1) Goals, (2) Preferences (optional), (3) Budget (optional), (4) Shopping habits (optional), (5) Location (required for live store pricing), (6) Review/Welcome. **Friction:** no quick action to skip optional steps 2–4 directly to Step 5 (Location). |
| First Authenticated Home | `src/app/page.tsx` | **Strong.** Personalized greeting, goal pills, budget snapshot card (with setup CTA when unconfigured), deduplicated personalized rails with explanations, honest empty state for `You may want again`, and `Running low?` when due restocks exist. |

## 2. Targeted Improvements (Minimal, High-Value)

1. **Add "Skip optional steps →" shortcut on Onboarding Steps 2–4** (`src/app/onboarding/page.tsx`):
   - Lets impatient first-time users jump directly to Step 5 (**Location**, which remains required for store inventory/pricing/checkout) without removing or weakening any downstream dependency.
2. **Add brief inline guidance on how goals & preferences work** on the first-time onboarding completion screen (Step 6) pointing users clearly to where they can edit goals, budget, and hidden products later (`/account` & `/account/hidden-products`).
3. **Preserve everything else that already works cleanly** — zero unnecessary rewrites, zero popups/tutorials, zero fake data.
