# Zuno — Phase A Runtime Verification Report

**Date:** 2026-12-25  
**Server URL:** `http://localhost:3000` (`npm run start`, Next.js 15.5.4 production server)  
**Database Used:** Isolated copy `scratch/runtime-verify/zuno-verify.db` (original `data/zuno.db` remained 100% untouched)  
**Env Overrides:** `DATABASE_PATH=<isolated copy>`, `ORDER_SIM_SECONDS=120`, `APP_ORIGIN=http://localhost:3000`  
**Code Changes Made:** None (verification-only run)

## 1. Test Summary

| Test Area | Result | Evidence |
|---|---|---|
| Test 1 — Application startup | **PASS** | `next start` ready in `3.3s`; `GET /api/health` → `200`; `GET /` → `200`; zero server log errors |
| Test 2 — Authentication (API runtime) | **PASS** | Unauthenticated `GET /api/budget`, `GET /api/orders/1`, `POST /api/checkout/session` → `401`; signup → `201`; `/api/auth/me` returned test user; logout → `200` and revoked session (`user: null`); login → `200` |
| Test 3 — Shopping & simulated checkout (API runtime) | **PASS** | Resolved `Gachibowli` → `Zuno Gachibowli` (`storeId=1`); created address (`addressId=1`); searched `milk` → `Toned Milk` (`variantId=1`); checkout session `amount=135`; placed `orderId=1`; inventory deducted `11 → 9` (`-2`); budget `spent=135`; `reminders=1` |
| Test 4 — Order cancellation & idempotency (API runtime) | **PASS** | Cross-user cancel blocked (`404`); owner cancel → `200` `{ ok: true }`; inventory restored `9 → 11` (once); budget `spent=0`, `categorySpend=[]`, `recentPurchases=[]`; `purchase_history` rows preserved (`1`); active restock reminders `0`; repeat cancel → `200` `{ ok: true, alreadyCancelled: true }`, stock stayed `11`, `order_events` (`cancelled`) count stayed `1` |
| Test 5 — Security / CSRF / Origin (API runtime) | **PASS** | `GET /api/health` & `HEAD /api/health` → `200`; untrusted `Origin: https://evil.example` → `403`; `Sec-Fetch-Site: cross-site` → `403`; missing `Origin` → `403`; valid same-origin `POST` allowed |
| Test 6 — Regression suite | **PASS** | `typecheck` (0), `lint` (0), `test` (6/6 files, 33/33 tests, 7.82s), `build` (0, verified prior run, unchanged source) |
| Interactive Chrome browser verification | **NOT TESTED** | Browser subagent could not attach: `Could not find DevToolsActivePort for chrome at C:\Users\ASUS\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` (ENOENT). Browser console and visual click-through require Chrome remote debugging (`chrome://inspect/#remote-debugging`). |

## 2. Detailed Live HTTP Verification Output (26 / 26 Passed)

```text
PASS | Server startup & readiness | GET /api/health returned 200
PASS | Home page GET / | status=200
PASS | GET /api/health unaffected by CSRF | status=200
PASS | HEAD /api/health unaffected by CSRF | status=200
PASS | Untrusted external Origin rejected | status=403, error=Request blocked: untrusted origin
PASS | Cross-site Sec-Fetch-Site rejected | status=403, error=Request blocked: untrusted origin
PASS | Missing Origin rejected (403) | status=403, error=Request blocked: missing Origin header
PASS | Protected routes enforce 401 without auth | budget=401, order=401, checkout=401
PASS | Signup creates account & session | status=201
PASS | Authenticated /api/auth/me returns user | status=200, email=runtime-verify@example.com
PASS | Logout succeeds | status=200
PASS | Session revoked after logout | status=200, user=null
PASS | Login succeeds & issues session | status=200
PASS | Location resolved to store | storeId=1, store=Zuno Gachibowli
PASS | Address created | addressId=1
PASS | Product search returns in-stock milk item | variantId=1, name=Toned Milk
PASS | Checkout session created | sessionId=8db981e1-a855-4dc2-8d70-c8eda94a2add, amount=135
PASS | Simulated checkout places order | orderId=1
PASS | Inventory deducted by exact quantity (2) | before=11, after=9
PASS | Budget & restock reflect active order | spent=135, reminders=1
PASS | Cross-user order cancel blocked (404) | status=404
PASS | Order cancellation succeeds | status=200, body={"ok":true}
PASS | Inventory restored exactly once | before=11, afterCancel=11
PASS | Budget excludes cancelled order & history preserved | spent=0, catSpend=0, recent=0, historyRows=1
PASS | Restock reminder invalidated after cancellation | activeReminders=0
PASS | Repeat cancellation is idempotent | status=200, body={"ok":true,"alreadyCancelled":true}, stock=11, events=1

SUMMARY: 26/26 passed, 0 failed
```

## 3. Original Database Preservation Check

- `data/zuno.db` size: `368,640` bytes (unchanged)
- `PRAGMA integrity_check`: `ok`
- `users`: `1` (unchanged)
- `orders`: `0` (unchanged)

## 4. Server Logs

```text
▲ Next.js 15.5.4
- Local:        http://localhost:3000
- Network:      http://10.192.5.219:3000
✓ Starting...
✓ Ready in 3.3s
```

No runtime exceptions, hydration warnings, or unhandled rejections occurred on the server. Server was cleanly terminated after verification.

## 5. Final Status

**PARTIAL** — Every live server, HTTP API, authentication, checkout, cancellation, idempotency, CSRF/Origin, database preservation, and regression check **passed** (26/26 live probes + 33/33 Vitest tests). Interactive Chrome browser click-through and browser console inspection remain **NOT TESTED** because Chrome remote debugging was not enabled on this machine.
