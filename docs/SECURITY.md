# Security

## Authentication & Sessions (`src/lib/auth.ts`)
- **Password hashing:** Node `crypto.scryptSync` with random 16-byte per-user salt, verified via `crypto.timingSafeEqual`.
- **Sessions:** 32-byte random `base64url` tokens stored **hashed (SHA-256)** in SQLite `sessions` table with 30-day expiry.
- **Cookies:** `zuno_session` set with `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Zero tokens or passwords in `localStorage`.

## Authorization & Data Isolation
- Every protected API route (`/api/addresses`, `/api/checkout/*`, `/api/orders/[id]`, `/api/goals`, `/api/budget`, `/api/replenishment*`, `/api/ai/support`) verifies `currentUser()` and scopes all queries by `user.id`.
- Sensitive user-provided dietary/allergy preferences are never inferred and can be edited or cleared in `/onboarding`.

## Input Validation & Rate Limiting
- Request bodies validated with Zod (`parseBody`).
- Sliding-window rate limiting (`src/lib/rate-limit.ts`) on `/api/auth/signup`, `/api/auth/login`, `/api/ai/chat`, and `/api/ai/support`.

## Secret & Data Hygiene
- `.gitignore` excludes `.env*` (except `.env.example`), `/data/`, `*.db`, `*.db-wal`, and `*.db-shm`.
- Atomic SQLite transactions protect `payAndPlaceOrder()` and `cancelOrder()` from race conditions / double-spends.

## Known Limitations
- In-memory rate limiter resets on restart and is single-process only.
- Add strict `Origin` CSRF verification on state-changing routes before public multi-origin deployment.
- No email verification or password-reset flow yet.
