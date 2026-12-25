# Phase D4 — End-to-End Demo Report

**Project:** Zuno — Shop Smarter. Live Better.  
**Repository:** `tezlt-rea-blinkit`  
**Environment:** Isolated production build (`next start -p 3105`) with temporary SQLite copy (`scratch/qa-d4-zuno.db`)  
**Browser:** Headless Google Chrome via CDP (`Chrome/159.0.8154.113`)  
**Run Timestamp:** `2026-12-25T15:26:09.943Z`  

## 1. Health Endpoint Check (Post-Fix)

`GET /api/health` → **HTTP `200`**

```json
{
  "ok": true,
  "status": "healthy",
  "ai": { "enabled": false, "mode": "deterministic_fallback" },
  "database": { "ok": true, "engine": "sqlite", "stores": 4, "products": 191, "inStockRows": 752 }
}
```

## 2. 20-Step Fresh-User Demo Walkthrough

| # | Step | Result | Evidence |
|---|---|---|---|
| 1 | Open landing page (`/`) | **PASS** | Renders `"Shop Smarter. Live Better."` |
| 2 | Create new account (`POST /api/auth/signup`) | **PASS** | HTTP `201` (`d4-demo-1798212372117@example.com`) |
| 3 | Complete onboarding (`PUT /api/goals`) | **PASS** | HTTP `200`, goals/preferences/budget saved |
| 4 | Select delivery location (`POST /api/location`) | **PASS** | HTTP `200`, `storeId: 1` (`Zuno Gachibowli`) |
| 5 | Reach personalized homepage (`/`) | **PASS** | 3 recommendation sections; top item `Poha Thick` (`variantId: 74`, `productId: 63`) |
| 6 | Browse category (`/cn/dairy-bread-and-eggs/1`) | **PASS** | Heading + 1,201 chars rendered |
| 7 | Search product (`/s?q=milk`) | **PASS** | Matching results rendered |
| 8 | View product details (`/p/63`) | **PASS** | Full PDP rendered |
| 9–10 | Add to cart & verify server price (`POST /api/cart/price`) | **PASS** | HTTP `200`, server-calculated total `₹159`, `stockBefore: 41` |
| 11 | Complete simulated checkout (`session` + `pay` `method: "UPI"`) | **PASS** | HTTP `200`, `orderId: 5`, `stockAfterOrder: 39`, `spentAfterOrder: ₹159` |
| 12 | Open order details (`/orders/5`) | **PASS** | DB status `"placed"` |
| 13 | Cancel eligible order (`POST /api/orders/5`) | **PASS** | HTTP `200` `{ ok: true }`, DB status `"cancelled"` |
| 14 | Verify inventory restoration | **PASS** | Stock restored `41 → 39 → 41` |
| 15 | Verify budget recalculation | **PASS** | Spent updated `₹159 → ₹0` |
| 16–17 | Open AI assistant & verify deterministic fallback | **PASS** | HTTP `200`, `mode: "deterministic_fallback"`, real store match returned |
| 18 | Submit recommendation feedback (`POST /api/recommendations/feedback`) | **PASS** | HTTP `201` (`not_interested` on `productId: 63`) |
| 19 | Restore hidden recommendation (`/account/hidden-products` + `DELETE`) | **PASS** | HTTP `200` |
| 20 | Open Smart Restock & Notifications (`/restock`, `/notifications`) | **PASS** | Both rendered cleanly (1,027 and 1,048 chars) |

**Result:** **20/20 steps PASSED** · **0 console errors** · **0 failed network requests**.

## 3. Screenshots Captured

Saved in conversation scratch (`screenshots-d4/`):
- `d4-01-landing-1440x900.png` (inspected — clean)
- `d4-02-onboarding-1440x900.png`
- `d4-03-home-personalized-1440x900.png` (inspected — clean)
- `d4-04-pdp-1440x900.png`
- `d4-05-order-detail-1440x900.png`
- `d4-06-assistant-1440x900.png`
- `d4-07-hidden-products-1440x900.png`
- `d4-08-restock-1440x900.png`
- `d4-09-notifications-1440x900.png`
- `d4-10-home-mobile-390x844.png` (inspected — clean)

## 4. Simulated vs. Live Integrations

| Capability | Status |
|---|---|
| Auth, sessions, onboarding, goals, budgets | **Live (SQLite)** |
| Product catalog, search (FTS5), store inventory | **Live (SQLite, fictional demo data)** |
| Recommendations, feedback & hidden management | **Live (deterministic engine)** |
| Smart restock & in-app notifications | **Live (SQLite, in-app only)** |
| Payments & checkout settlement | **Simulated** (no real payment gateway / money charged) |
| Dark stores, riders & delivery ETAs | **Simulated** (`ORDER_SIM_SECONDS` stage timer) |
| LLM chat (`ANTHROPIC_API_KEY`) | **Optional** — deterministic SQLite fallback active in this demo |
| Email / SMS / push notifications | **Not implemented** (in-app only) |
