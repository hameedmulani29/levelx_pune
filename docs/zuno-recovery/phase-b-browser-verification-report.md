# Zuno — Phase B Browser Verification Report

**Date:** 2026-12-25  
**Browser:** System Google Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`, headless)  
**Automation Framework:** `playwright-core` installed in an isolated scratch directory (`scratch/pw-runner`) — **zero changes** to `package.json` or `package-lock.json`  
**Server URL:** `http://localhost:3000` (`npm run start`, Next.js 15.5.4 production build)  
**Database Used:** Isolated copy `scratch/phase-b-verify/zuno-phase-b.db` (original `data/zuno.db` untouched)

## 1. Screenshots Captured

Stored at `C:\Users\ASUS\.gemini\antigravity\brain\8a5220fc-b9be-4477-8cdd-17b2550e8062\scratch\phase-b-verify\screenshots\`:
- Guest landing: `guest-landing-mobile-390x844.png`, `guest-landing-tablet-768x1024.png`, `guest-landing-tablet-land-1024x768.png`, `guest-landing-desktop-1280x800.png`, `guest-landing-large-1440x900.png`
- Storefront home: `storefront-home-mobile-390x844.png`, `storefront-home-tablet-768x1024.png`, `storefront-home-tablet-land-1024x768.png`, `storefront-home-desktop-1280x800.png`, `storefront-home-large-1440x900.png`
- Flows: `onboarding-location-desktop.png`, `search-discovery-desktop.png`, `restock-desktop.png`, `order-support-desktop.png`

## 2. Browser Journey Results (35 / 35 Passed)

| Group | Check | Result | Evidence |
|---|---|---|---|
| **A. Guest Landing** | Exactly one navigation bar (`header=0`, `mobileNav=0`, `nav=1`) | **PASS** | Single clean nav with logo, section anchors, Login, Get Started |
| **A. Guest Landing** | No broken images | **PASS** | `broken=[]` |
| **A. Guest Landing** | Get Started CTA links to signup | **PASS** | `href=/login?mode=signup` |
| **A. Guest Landing** | Zero horizontal overflow across all 5 viewports | **PASS** | `390`, `768`, `1024`, `1280`, `1440` all `scrollWidth === innerWidth` |
| **B. Responsive Nav** | Mobile nav visible only at `390×844` | **PASS** | `{"desktop":false,"tablet":false,"mobile":true}` |
| **B. Responsive Nav** | Tablet nav visible only at `768×1024` & `1024×768` | **PASS** | `{"desktop":false,"tablet":true,"mobile":false}` |
| **B. Responsive Nav** | Desktop nav visible only at `1280×800` & `1440×900` | **PASS** | `{"desktop":true,"tablet":false,"mobile":false}` |
| **B. Responsive Nav** | Zero horizontal overflow on `/` across all 5 viewports | **PASS** | `scrollWidth === innerWidth` at every viewport |
| **B. AI Promo** | `AiPromo` uses lavender surface | **PASS** | `lavenderSections=1` |
| **C. Onboarding** | Signup redirects to `/onboarding` | **PASS** | Redirected to `http://localhost:3000/onboarding` |
| **C. Onboarding** | Step 5 Location selects supported store (`Gachibowli`) | **PASS** | `✓ Gachibowli` displayed |
| **C. Onboarding** | Homepage loads without blocking `LocationGate` | **PASS** | `gateVisible=false` |
| **C. Existing User** | Login goes straight to `/` (no onboarding loop) | **PASS** | `url=http://localhost:3000/` |
| **D. Discovery** | Empty `/s` shows real DB categories | **PASS** | `categoryLinks=17` |
| **D. Discovery** | SearchBox `Enter` navigates to highlighted suggestion | **PASS** | `url=http://localhost:3000/s?q=Milk%20Chocolate%20Bar` |
| **D. Discovery** | Product detail page opens cleanly | **PASS** | `url=http://localhost:3000/p/106` |
| **E. Restock** | Add to Basket resolves real server price (never `₹0`) | **PASS** | Header cart updated to `"1 item ₹26"` (matching `Toned Milk` `₹26`) |
| **F. Order Support** | Support button visible without `ANTHROPIC_API_KEY` | **PASS** | `visible=true` |
| **F. Order Support** | Deterministic fallback responds with real order status | **PASS** | Returned `Order #2 status is currently "Order placed"` |
| **G. Accessibility** | SearchBox `ArrowDown`/`ArrowUp` updates `aria-activedescendant` | **PASS** | `search-suggestion-0` → `1` → `0` |
| **G. Accessibility** | SearchBox `Escape` dismisses suggestions | **PASS** | `visible=0` |
| **G. Accessibility** | Sheet moves focus inside dialog on open | **PASS** | `inside=true` |
| **G. Accessibility** | Sheet traps `Tab` and `Shift+Tab` inside dialog | **PASS** | `stayedInside=true` across 6 cycles |
| **G. Accessibility** | Sheet closes on `Escape` and restores focus to trigger | **PASS** | `closed=true, focusRestored=true` |

## 3. Runtime Diagnostics

- **Console errors:** `0`
- **Page errors (uncaught exceptions / hydration):** `0`
- **Failed network requests:** `0`

## 4. Defect Discovered & Fixed During Visual Screenshot Inspection

Visual inspection of the captured screenshots caught **3 remaining WCAG AA contrast defects** in `src/components/chat.tsx` that had used white text on `#9385F5` (`bg-lavender text-white`, ~3.15:1 contrast):
1. Floating `Ask Zuno AI` pill button (line 372) → changed to `bg-lavender text-ink` (`#17211B` on `#9385F5`, passes WCAG AA).
2. Chat send button (line 188) → changed to `bg-lavender text-ink`.
3. User chat message bubble (line 124) → changed to `bg-lavender text-ink`.

## 5. Final Regression Checks (Post-Fix)

| Command | Result |
|---|---|
| `npm run typecheck` | Exit code `0` |
| `npm run lint` | Exit code `0` |
| `npm test` | Exit code `0` — 7 test files passed, **37 tests passed** (5.55s) |
| `npm run build` | Exit code `0` — compiled in 17.1s, Edge Middleware `35.1 kB` |

## 6. Database Preservation Check

- `data/zuno.db`: `368,640` bytes (unchanged)
- `PRAGMA integrity_check`: `ok`
- `users`: `1`, `orders`: `0` (unchanged)

## 7. Final Status

**PASS** — All 35 automated real-Chrome browser checks passed with 0 console/page/network errors across all 5 viewports, the 3 visual contrast defects discovered in `src/components/chat.tsx` were fixed cleanly, and all regression checks (`typecheck`, `lint`, `test`, `build`) passed.
