# Phase C3.3 — Implementation Report: Notification Center, Preferences & Timezone Policy

**Date:** 2026-12-25  
**Repository:** `tezlt-rea-blinkit` (Zuno — Shop Smarter. Live Better.)  
**Database:** SQLite (`better-sqlite3` + Drizzle ORM) — **non-destructive additive migrations only**.

## 1. Summary of Changes

Phase C3.3 implements a persistent, DB-deduplicated in-app notification center, per-user category preferences, and a shared IANA timezone policy (`Asia/Kolkata` default) adopted across C2 budget periods, C3.2 restock day math, and C3.3 alerts.

### Key Capabilities Delivered

1. **Shared IANA Timezone Engine ([timezone.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/timezone.ts))**
   - `DEFAULT_TIMEZONE = "Asia/Kolkata"` with `isValidTimeZone()` validated via `Intl.DateTimeFormat`.
   - Two-pass DST-safe `zonedMidnightToUtc()`, `formatDateKeyInTimeZone()`, `calendarDaysBetweenInTimeZone()`, and `daysInMonth()`.
   - Adopted in C2 ([finance/config.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/finance/config.ts), [finance/index.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/finance/index.ts)) and C3.2 ([restock/config.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/restock/config.ts)) — no longer depends on the hosting runtime's local timezone.

2. **Additive, Migration-Safe Schema Extension ([schema.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/db/schema.ts), [db/index.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/db/index.ts))**
   - Added nullable `user_preferences.timezone TEXT`.
   - Extended `in_app_notifications` with `action_url`, `dedupe_key`, `read_at`, `dismissed`, `expires_at`.
   - Added unique partial index `notif_dedupe_uidx` on `dedupe_key WHERE dedupe_key IS NOT NULL` for DB-level idempotency.
   - Added indexes `notif_user_created_idx` and `notif_user_type_idx`.
   - Created `notification_preferences` table (`restock_enabled`, `orders_enabled`, `budget_enabled`, `system_enabled`, `updated_at`). Missing row defaults safely to all enabled.

3. **Idempotent Notification Engine ([notifications/index.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/notifications/index.ts))**
   - `createNotificationIdempotent()` uses SQLite `INSERT OR IGNORE` backed by `notif_dedupe_uidx`, validates metadata with Zod, sanitizes `actionUrl` to safe internal relative paths, and respects category preferences.
   - **Order lifecycle integration ([orders.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/lib/orders.ts)):** emits deduplicated notifications only after DB mutations succeed (`placed`, simulated stage advancements, and `cancelled`).
   - **Restock reconciliation:** consumes C3.2 `getSmartRestockPredictions()` and alerts only on `due_soon` / `overdue` (never `learning` or `unavailable`).
   - **Budget reconciliation:** consumes C2 `getFinancialInsights()` thresholds (`70%` caution, `90%` high, `100%` exceeded), deduped by period and threshold level.
   - Pagination, unread counts, mark read, mark all read, and dismiss (preserves history).

4. **Authenticated API Routes**
   - `GET /api/notifications` ([route.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/api/notifications/route.ts)) — supports `?category=`, `?unread=1`, `?reconcile=1`, `?limit=`, `?offset=`.
   - `PATCH /api/notifications/[id]` ([route.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/api/notifications/[id]/route.ts)) — mark read or dismiss with ownership check.
   - `POST /api/notifications/read-all` ([route.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/api/notifications/read-all/route.ts)) — mark all unread as read.
   - `GET` & `PUT /api/notifications/preferences` ([route.ts](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/api/notifications/preferences/route.ts)) — partial category toggles + validated IANA `timezone`.

5. **UI Integration**
   - Header notification bell with unread count & recent dropdown ([notification-bell.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/components/notification-bell.tsx), [header.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/components/header.tsx)).
   - Full `/notifications` center ([notifications/page.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/notifications/page.tsx)) with category chips, `Unread only` toggle, mark read, mark all read, dismiss, pagination (`Load more`), empty/loading/error states, and honest in-app delivery note.
   - Notification preferences & timezone selector in `/account` ([account/page.tsx](file:///d:/LevelX-PUNE/tezlt-rea-blinkit/src/app/account/page.tsx)).

## 2. Files Created / Modified

### New Files
- `src/lib/timezone.ts`
- `src/lib/notifications/index.ts`
- `src/lib/notifications/notifications.test.ts`
- `src/app/api/notifications/route.ts`
- `src/app/api/notifications/[id]/route.ts`
- `src/app/api/notifications/read-all/route.ts`
- `src/app/api/notifications/preferences/route.ts`
- `src/components/notification-bell.tsx`
- `src/app/notifications/page.tsx`
- `docs/zuno-recovery/phase-c3-3-preflight-audit.md`
- `docs/zuno-recovery/phase-c3-3-implementation-report.md`
- `docs/zuno-recovery/phase-c3-3-test-report.md`
- `docs/zuno-recovery/phase-c3-3-remaining-risks.md`

### Modified Files
- `src/lib/db/schema.ts`
- `src/lib/db/index.ts`
- `src/lib/finance/config.ts`
- `src/lib/finance/index.ts`
- `src/lib/restock/config.ts`
- `src/lib/orders.ts`
- `src/components/header.tsx`
- `src/app/account/page.tsx`
