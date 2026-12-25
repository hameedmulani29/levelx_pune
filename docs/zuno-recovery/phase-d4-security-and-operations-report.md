# Phase D4 — Security and Operations Report

**Project:** Zuno — Shop Smarter. Live Better.  
**Repository:** `tezlt-rea-blinkit`  

## 1. Security Controls Verified

| Control | Implementation | Status |
|---|---|---|
| Password hashing | Per-user salted `scrypt` | Preserved |
| Sessions | Server-side opaque session tokens in SQLite, `HttpOnly`, `SameSite`, `Secure` in production | Preserved |
| CSRF / Origin check | Allowlist via `APP_ORIGIN`, `ALLOWED_ORIGINS`, `NEXT_PUBLIC_APP_URL` | Preserved |
| Authorization / Ownership | Derived from `currentUser()` server-side; client-supplied user IDs ignored | Preserved |
| Server-side pricing | Cart pricing & checkout totals recomputed from SQLite on server | Verified (`₹159`) |
| Inventory integrity | Transactional decrement on checkout and single-time restore on cancel | Verified (`41→39→41`) |
| Input validation | Zod schemas on all API mutation payloads | Preserved |
| Rate limiting | Per-route limiter in `src/lib/rate-limit.ts` | **Single-process caveat below** |
| Health endpoint hygiene | `GET /api/health` returns only aggregate status/counts, no paths/secrets/stack traces | Fixed in D4 |

## 2. Critical Operational Caveat: In-Memory Rate Limiter

The current rate limiter stores counters in process memory (`Map`).

- It **does NOT share state** across multiple Node.js processes, containers, or serverless workers.
- It resets on process restart.
- Therefore, **staging must run as a single Node.js process**. Before multi-instance public production scaling, replace it with a shared store (e.g. Redis or persistent rate-limit backing).

## 3. Observability & Error Handling

- `GET /api/health` (`runtime = "nodejs"`, `dynamic = "force-dynamic"`) accurately reflects SQLite connectivity and returns HTTP `503` `{ ok: false, status: "unhealthy", error: "database_unavailable" }` if the DB query fails.
- Database error details are written to server stderr (`console.error`), never returned to HTTP clients.
- No paid external APM or monitoring service was added.

## 4. Operational Requirements for Staging

- HTTPS termination in front of the Node.js process (for `Secure` cookies and browser trust).
- Exact `APP_ORIGIN` configured to match the public HTTPS origin.
- Persistent writable volume mounted for `DATABASE_PATH`.
- Scheduled WAL-safe backups (`better-sqlite3` `.backup()` or `sqlite3 .backup`).
- Single replica only (`replicas = 1`).
