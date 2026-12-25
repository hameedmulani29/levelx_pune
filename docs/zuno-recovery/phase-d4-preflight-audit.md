# Phase D4 — Preflight Audit

**Project:** Zuno — Shop Smarter. Live Better.  
**Repository:** `tezlt-rea-blinkit`  
**Phase:** D4 — Staging Deployment & Demo Readiness  
**Date:** 2026-12-25  

## 1. Scope & Safety Verification

- Existing uncommitted changes in the repository were preserved untouched.
- `.env.local`, `data/zuno.db`, migrations, and `package-lock.json` were not deleted, reset, or overwritten.
- No Supabase dependency or external paid hosting service was introduced.
- All QA runs used isolated temporary SQLite copies under the scratch directory with `DATABASE_PATH` overridden.

## 2. Key Architecture Findings

| Area | Current Implementation | Staging Implication |
|---|---|---|
| Framework | Next.js 15.5.4 App Router, React 19, TypeScript strict | Standard Node.js server (`next start`) |
| Database | SQLite via `better-sqlite3`, Drizzle ORM, FTS5, WAL mode | Requires persistent writable disk; **not safe on serverless ephemeral FS** |
| Native packages | `next.config.ts` sets `serverExternalPackages: ["better-sqlite3"]` | Requires Node.js runtime (`runtime = "nodejs"`) |
| Auth & sessions | Per-user `scrypt` password hashing, opaque cookie sessions | Requires HTTPS + `Secure` cookies in staging/production |
| CSRF / Origin | Origin allowlist via `APP_ORIGIN`, `ALLOWED_ORIGINS`, `NEXT_PUBLIC_APP_URL` | Must set exact public staging origin |
| Rate limiter | In-memory `Map` per Node.js process (`src/lib/rate-limit.ts`) | **Single-process only** — not distributed across replicas |
| AI provider | Optional `ANTHROPIC_API_KEY`; deterministic SQLite-grounded fallback | Fully functional without an API key |
| Product catalog | 191 fictional products, 4 stores, 752 in-stock rows, 0/191 real photos | Clean icon fallbacks via `<ProductVisual />` |
| Timezone | Shared IANA utility (`src/lib/timezone.ts`, default `Asia/Kolkata`) | Consistent date boundaries across budgets/restock/notifications |

## 3. Defects Found & Fixed During D4

1. **`src/app/api/health/route.ts`:**
   - Previously called `getHealthStats()` without `await`, returning `database: {}`.
   - Previously leaked `(e as Error).message` in the HTTP response on DB failure.
   - **Fixed:** Exported `runtime = "nodejs"` and `dynamic = "force-dynamic"`, awaited `getHealthStats()`, returned sanitized `503 database_unavailable` on error, and logged details only to server stderr.
2. **`.env.example`:**
   - Updated to document only environment variables actually read by application code (`NODE_ENV`, `DATABASE_PATH`, `APP_ORIGIN`, `ALLOWED_ORIGINS`, `NEXT_PUBLIC_APP_URL`, `INTERNAL_API_TOKEN`, `ANTHROPIC_API_KEY`, `AI_MODEL`, `ORDER_SIM_SECONDS`).

## 4. Previous Phases Preserved

Phases A, B, C1, C2, C3.1, C3.2, C3.3, C3.4, C3.5, C3.5.1, D1, D2, and D3 remain intact with no regressions.
