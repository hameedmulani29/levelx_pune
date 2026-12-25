# Phase C3.3 — Preflight Audit: Notification Center, User Preferences & Timezone Policy

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Branch:** `main` (Phase A, B, C1, C2, C3.1, and C3.2 preserved intact)

## 1. Existing Notification & Timezone Architecture

| Area | File | Current State |
|---|---|---|
| Notifications table | `src/lib/db/schema.ts` (`in_app_notifications`) | Exists with `id`, `user_id`, `type` (`'restock' \| 'budget' \| 'order' \| 'goal'`), `title`, `body`, `meta`, `read`, `created_at`. Currently unused except `listInAppNotifications()` helper in `replenishment.ts`. |
| Notification prefs | None | No `notification_preferences` table exists yet. |
| User timezone | None | `user_preferences` has no `timezone` column. |
| C2 date handling | `src/lib/finance/config.ts` | Uses Node.js local timezone (`d.getFullYear()`, `d.getMonth()`, `d.getDate()`). |
| C3.2 date handling | `src/lib/restock/config.ts` | Uses Node.js local midnight (`startOfLocalDay`). |
| Header | `src/components/header.tsx` | No notification bell or unread indicator. |
| Account UI | `src/app/account/page.tsx` | No notification preferences or timezone setting. |
| Order lifecycle | `src/lib/orders.ts` | `payAndPlaceOrder()`, `getOrder()` (simulated stage transitions), and `cancelOrder()` do not emit persistent notifications. |

## 2. Gaps & Risks Identified

1. **No database-level deduplication on `in_app_notifications`:** Missing `dedupe_key` with a unique constraint; repeated reconciliation or retries could spam duplicates.
2. **Missing notification fields:** No `action_url`, `read_at`, `dismissed`, or `expires_at`.
3. **No per-category notification preferences:** Users cannot opt in/out of `restock`, `orders`, `budget`, or `system` notifications.
4. **No explicit user timezone strategy:** Both C2 and C3.2 relied on the hosting runtime's local timezone rather than a validated IANA timezone (`Asia/Kolkata` default for India-first Zuno).
5. **No notification center page or header bell UI.**

## 3. Minimal Safe Implementation Plan

1. **Shared IANA timezone module (`src/lib/timezone.ts`):**
   - `DEFAULT_TIMEZONE = "Asia/Kolkata"`.
   - `isValidTimeZone(tz)` validated via `Intl.DateTimeFormat`.
   - Pure UTC-to-local calendar date extraction, start-of-day UTC instant conversion (binary/iterative DST-safe solver), local day difference, and weekly/monthly period boundary calculation.
   - Adopt in both C2 (`src/lib/finance/`) and C3.2 (`src/lib/restock/`) defaulting to `Asia/Kolkata` when no user timezone is set.
2. **Additive, idempotent SQLite migrations (`src/lib/db/schema.ts` & `src/lib/db/index.ts`):**
   - Add `user_preferences.timezone TEXT`.
   - Add `action_url`, `dedupe_key`, `read_at`, `dismissed`, `expires_at` to `in_app_notifications` + unique index `notif_dedupe_uidx` on `dedupe_key WHERE dedupe_key IS NOT NULL`.
   - Add `notification_preferences` table (`user_id` PK FK CASCADE, `restock_enabled`, `orders_enabled`, `budget_enabled`, `system_enabled`, `updated_at`). Missing row defaults safely to all enabled.
   - Preserve existing rows in `data/zuno.db`.
3. **Idempotent notification engine (`src/lib/notifications/`):**
   - `index.ts`: Zod-validated metadata, preference read/update, `createNotificationIdempotent()` using `INSERT OR IGNORE` backed by the unique `dedupe_key` index, `listNotifications()` with pagination & category filter, `getUnreadCount()`, `markNotificationRead()`, `markAllNotificationsRead()`, `dismissNotification()`, `reconcileRestockNotifications()` (from C3.2 `due_soon`/`overdue`, ignoring `learning`/`unavailable`), and `reconcileBudgetNotifications()` (from C2 thresholds `70%`, `90%`, `100%`).
   - Order event integration in `src/lib/orders.ts` (inside `payAndPlaceOrder`, `getOrder` stage advancement, and `cancelOrder` — only after DB mutation succeeds).
4. **Authenticated, rate-limited API routes:**
   - `GET /api/notifications` (supports `?unread=1`, `?category=`, `?limit=`, `?offset=`, `?reconcile=1`).
   - `PATCH /api/notifications/[id]` (mark read / dismiss).
   - `POST /api/notifications/read-all`.
   - `GET` & `PUT /api/notifications/preferences` (category toggles + optional IANA `timezone`).
5. **UI:**
   - Header notification bell with live unread badge + recent dropdown linking to `/notifications`.
   - Full `/notifications` page (All / Unread tabs, category filter chips, mark read, mark all read, dismiss, pagination, empty/loading/error states).
   - Notification preferences + timezone selector inside `/account`.
6. **Tests (`src/lib/notifications/notifications.test.ts`):**
   - Cover creation, dedupe/concurrency, order transitions, restock due_soon/overdue vs. learning, budget threshold crossing, preferences defaults & updates, Asia/Kolkata vs. UTC vs. DST timezone boundaries, API auth/isolation/validation/Origin checks, and full regressions.
