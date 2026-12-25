# Zuno — Phase A Remaining Risks & Limitations

**Date:** 2026-12-25

## 1. Single-Instance In-Memory Rate Limiter

- `src/lib/rate-limit.ts` is now bounded (`DEFAULT_MAX_BUCKETS = 5000`) and prunes expired entries, so it will not leak memory on a single Node.js instance.
- **Limitation:** It is **not distributed**. If Zuno runs on multiple instances, containers, or serverless workers, each instance maintains separate rate-limit buckets.
- **Future work:** Replace the backing store with Redis (e.g., Upstash Redis or managed Redis) using sliding-window or token-bucket scripts before horizontal scaling.

## 2. Simulated Concurrency vs. Multi-Process SQLite Contention

- Integration tests run `Promise.allSettled` against an in-memory `better-sqlite3` database. Because `better-sqlite3` is synchronous inside a single Node.js event loop, true OS-level parallel writer contention across multiple processes was not simulated.
- `tx.immediate()` with WAL mode and conditional `UPDATE ... WHERE stock >= ?` is the correct SQLite primitive for both single-process and multi-process writers; however, under heavy multi-process load, `busy_timeout` tuning (`sqlite.pragma("busy_timeout = 5000")`) and retry handling for `SQLITE_BUSY` should be considered.

## 3. Live Origin Configuration in Production

- When `APP_ORIGIN` / `NEXT_PUBLIC_APP_URL` / `ALLOWED_ORIGINS` are unset, `src/lib/security.ts` falls back to `http://localhost:3000` and `http://127.0.0.1:3000`.
- **Action needed before deployment:** Explicitly set `APP_ORIGIN` (and `ALLOWED_ORIGINS` if multi-domain) in the production environment, and set `INTERNAL_API_TOKEN` only if server-to-server callers exist.
- Local development servers started on a non-3000 port will need `APP_ORIGIN=http://localhost:<port>`.

## 4. Browser-Level End-to-End Verification

- Automated checks verified TypeScript, ESLint, Vitest unit & real-SQLite integration tests, and Next.js production build.
- Interactive browser-level UI testing (clicking through login, checkout, order tracking, and cancellation in Chrome) was **not** performed in Phase A.

## 5. Pre-Existing Uncommitted Working Tree

- The repository still has the pre-existing unstaged changes (originally 114 entries: 45 modified, 15 deleted, 54 untracked) untouched from the prior Supabase-to-SQLite migration and UI phases.
- No commits were created in Phase A to avoid prematurely bundling unrelated changes.

## 6. Deferred Out-of-Scope Items

- Real payment gateway integration (checkout remains simulated).
- Persistent versioned Drizzle migrations directory (no schema changes were needed for Phase A).
- UI/UX polish, redesign, AI feature expansion, and deployment migration.
