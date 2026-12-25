# API Documentation

All API routes are Next.js Route Handlers under `src/app/api/**/route.ts` validated with Zod. Error responses use `{ error: string, ...extra }`.

## Auth & Session
| Method | Route | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Public (rate-limited) | Create account (`email`, `password` min 8, optional `name`), sets HttpOnly `zuno_session` cookie |
| `POST` | `/api/auth/login` | Public (rate-limited) | Verify credentials, sets `zuno_session` cookie, returns `needsOnboarding` |
| `POST` | `/api/auth/logout` | Public | Revoke session row in SQLite & clear cookie |
| `GET` | `/api/auth/me` | Public | Return authenticated `{ user }` or `{ user: null }` |

## Storefront & Search
| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | SQLite connectivity, table counts, AI mode |
| `POST` | `/api/location` | Public | Haversine store lookup (`lat`, `lng`, `label`), sets `tz_loc` cookie |
| `GET` | `/api/layout/home` | Location cookie | Returns server-driven UI block layout JSON |
| `GET` | `/api/search` | Public (`suggest`) / Location (`q`) | Autosuggest or FTS5 keyword search |
| `POST` | `/api/cart/price` | Location cookie | Server-side cart pricing, stock caps, dropped items, fees |

## Addresses, Checkout & Orders
| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET/POST/DELETE` | `/api/addresses` | Required | Saved address CRUD scoped to `user.id` |
| `POST` | `/api/checkout/session` | Required | Validate stock at address store, create 15-min `payment_sessions` row |
| `POST` | `/api/checkout/pay` | Required | Mock payment (`success`\|`fail`), atomic order creation, stock decrement, purchase/restock logging |
| `GET/POST` | `/api/orders/[id]` | Required | `GET` order status (advances simulated timeline) / `POST` cancel before packing & restock |

## Goals, Budget & Smart Replenishment
| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET/PUT` | `/api/goals` | Required | Read or save user goals, preferences, and optional budget |
| `GET/PUT` | `/api/budget` | Required | Read deterministic budget summary or update budget settings |
| `GET` | `/api/replenishment` | Required | List restock reminders (`?all=1` includes snoozed/dismissed/disabled) |
| `PATCH` | `/api/replenishment/[id]` | Required | Snooze (`snoozeDays`), dismiss, disable/enable, or override cycle (`overrideDays`) |

## AI Endpoints
| Method | Route | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/ai/chat` | Location cookie (optional auth, rate-limited) | LangGraph shopping assistant or deterministic SQLite fallback |
| `POST` | `/api/ai/search` | Location cookie | Natural-language query parsing + FTS5 search |
| `POST` | `/api/ai/substitutes` | Location cookie | In-stock replacement suggestions |
| `POST` | `/api/ai/support` | Required (rate-limited) | Order support assistant with fixed refund rule & ticket filing |
