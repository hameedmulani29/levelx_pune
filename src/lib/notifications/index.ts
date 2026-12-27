import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSqlite, schema } from "../db";
import { FINANCE_THRESHOLDS } from "../finance/config";
import { getFinancialInsights } from "../finance";
import { getSmartRestockPredictions } from "../restock";
import { DEFAULT_TIMEZONE, isValidTimeZone, resolveTimeZone } from "../timezone";

export const NOTIFICATION_CATEGORIES = ["restock", "orders", "budget", "system"] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const NotificationMetadataSchema = z
  .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
  .default({});

export interface NotificationView {
  id: number;
  category: NotificationCategory;
  title: string;
  body: string;
  actionUrl: string | null;
  read: boolean;
  readAt: string | null;
  dismissed: boolean;
  createdAt: string;
  expiresAt: string | null;
}

export interface NotificationPreferencesView {
  restockEnabled: boolean;
  ordersEnabled: boolean;
  budgetEnabled: boolean;
  systemEnabled: boolean;
  timezone: string;
}

/** Normalize legacy `order` / `goal` DB values to the 4 canonical categories. */
function normalizeCategory(raw: string): NotificationCategory {
  if (raw === "restock") return "restock";
  if (raw === "orders" || raw === "order") return "orders";
  if (raw === "budget") return "budget";
  return "system";
}

/** Read a user's validated IANA timezone (defaults to `Asia/Kolkata` without modifying DB). */
export function getUserTimeZone(userId: string): string {
  const db = getDb();
  const row = db
    .select({ timezone: schema.userPreferences.timezone })
    .from(schema.userPreferences)
    .where(eq(schema.userPreferences.userId, userId))
    .get();
  return resolveTimeZone(row?.timezone);
}

/** Persist an explicit IANA timezone for a user without overwriting unrelated preference fields. */
export function saveUserTimeZone(userId: string, timeZone: string): string {
  if (!isValidTimeZone(timeZone)) {
    throw new Error("invalid_timezone");
  }
  const clean = timeZone.trim();
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db
    .select({ userId: schema.userPreferences.userId })
    .from(schema.userPreferences)
    .where(eq(schema.userPreferences.userId, userId))
    .get();

  if (existing) {
    db.update(schema.userPreferences)
      .set({ timezone: clean, updatedAt: now })
      .where(eq(schema.userPreferences.userId, userId))
      .run();
  } else {
    db.insert(schema.userPreferences)
      .values({
        userId,
        diet: "none",
        allergies: "[]",
        preferredCategories: "[]",
        shoppingFrequency: "weekly",
        onboardingCompleted: false,
        timezone: clean,
        updatedAt: now,
      })
      .run();
  }
  return clean;
}

/** Read per-user notification category preferences. Missing row defaults safely to all enabled. */
export function getNotificationPreferences(userId: string): NotificationPreferencesView {
  const db = getDb();
  const row = db
    .select()
    .from(schema.notificationPreferences)
    .where(eq(schema.notificationPreferences.userId, userId))
    .get();

  return {
    restockEnabled: row ? Boolean(row.restockEnabled) : true,
    ordersEnabled: row ? Boolean(row.ordersEnabled) : true,
    budgetEnabled: row ? Boolean(row.budgetEnabled) : true,
    systemEnabled: row ? Boolean(row.systemEnabled) : true,
    timezone: getUserTimeZone(userId),
  };
}

/** Partially update notification category preferences (and optional timezone) without clobbering other fields. */
export function saveNotificationPreferences(
  userId: string,
  patch: {
    restockEnabled?: boolean;
    ordersEnabled?: boolean;
    budgetEnabled?: boolean;
    systemEnabled?: boolean;
    timezone?: string;
  },
): NotificationPreferencesView {
  if (patch.timezone !== undefined) {
    saveUserTimeZone(userId, patch.timezone);
  }

  const db = getDb();
  const now = new Date().toISOString();
  const existing = db
    .select()
    .from(schema.notificationPreferences)
    .where(eq(schema.notificationPreferences.userId, userId))
    .get();

  const next = {
    restockEnabled: patch.restockEnabled ?? (existing ? Boolean(existing.restockEnabled) : true),
    ordersEnabled: patch.ordersEnabled ?? (existing ? Boolean(existing.ordersEnabled) : true),
    budgetEnabled: patch.budgetEnabled ?? (existing ? Boolean(existing.budgetEnabled) : true),
    systemEnabled: patch.systemEnabled ?? (existing ? Boolean(existing.systemEnabled) : true),
  };

  if (existing) {
    db.update(schema.notificationPreferences)
      .set({ ...next, updatedAt: now })
      .where(eq(schema.notificationPreferences.userId, userId))
      .run();
  } else {
    db.insert(schema.notificationPreferences)
      .values({ userId, ...next, updatedAt: now })
      .run();
  }

  return getNotificationPreferences(userId);
}

function isCategoryEnabled(prefs: NotificationPreferencesView, category: NotificationCategory): boolean {
  switch (category) {
    case "restock":
      return prefs.restockEnabled;
    case "orders":
      return prefs.ordersEnabled;
    case "budget":
      return prefs.budgetEnabled;
    case "system":
      return prefs.systemEnabled;
  }
}

function sanitizeActionUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  // Only allow safe internal relative paths.
  return trimmed.startsWith("/") && !trimmed.startsWith("//") ? trimmed.slice(0, 200) : null;
}

/**
 * Idempotent DB-level notification creation backed by UNIQUE index `notif_dedupe_uidx`.
 * Respects user category preferences (never writes new notifications for disabled categories).
 * Uses targeted `ON CONFLICT(dedupe_key)` so ONLY deduplication conflicts are ignored;
 * unexpected CHECK, NOT NULL, or foreign-key errors surface instead of being swallowed.
 * Returns `{ created: true, id }` if inserted, or `{ created: false }` if skipped/deduplicated.
 */
export function createNotificationIdempotent(params: {
  userId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  dedupeKey: string;
  actionUrl?: string | null;
  meta?: Record<string, string | number | boolean | null>;
  expiresAt?: string | null;
  createdAt?: string;
}): { created: boolean; id?: number } {
  if (!(NOTIFICATION_CATEGORIES as readonly string[]).includes(params.category)) {
    throw new Error(`Invalid notification category: ${String(params.category)}`);
  }
  const prefs = getNotificationPreferences(params.userId);
  if (!isCategoryEnabled(prefs, params.category)) {
    return { created: false };
  }

  const metaParsed = NotificationMetadataSchema.safeParse(params.meta ?? {});
  const safeMeta = JSON.stringify(metaParsed.success ? metaParsed.data : {});
  const safeUrl = sanitizeActionUrl(params.actionUrl);
  const now = params.createdAt ?? new Date().toISOString();

  const sqlite = getSqlite();
  const info = sqlite
    .prepare(
      `INSERT INTO in_app_notifications
         (user_id, type, title, body, meta, action_url, dedupe_key, read, dismissed, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
       ON CONFLICT(dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
    )
    .run(
      params.userId,
      params.category,
      params.title.slice(0, 120),
      params.body.slice(0, 400),
      safeMeta,
      safeUrl,
      params.dedupeKey.slice(0, 180),
      params.expiresAt ?? null,
      now,
    );

  return info.changes === 1 ? { created: true, id: Number(info.lastInsertRowid) } : { created: false };
}

const ORDER_STATUS_COPY: Record<string, { title: string; body: (id: number) => string }> = {
  placed: {
    title: "Order placed",
    body: (id) => `Your order #${id} has been placed and sent to the store.`,
  },
  packing: {
    title: "Order being packed",
    body: (id) => `Your order #${id} is currently being packed.`,
  },
  out_for_delivery: {
    title: "Order out for delivery",
    body: (id) => `Your order #${id} is on the way to your address.`,
  },
  delivered: {
    title: "Order delivered",
    body: (id) => `Your order #${id} has been delivered. Enjoy your groceries!`,
  },
  cancelled: {
    title: "Order cancelled",
    body: (id) => `Your order #${id} was cancelled and stock has been restored.`,
  },
};

/** Emit a deduplicated order lifecycle notification strictly after DB mutation succeeds. */
export function notifyOrderStatus(userId: string, orderId: number, status: string): { created: boolean } {
  const copy = ORDER_STATUS_COPY[status];
  if (!copy) return { created: false };
  return createNotificationIdempotent({
    userId,
    category: "orders",
    title: copy.title,
    body: copy.body(orderId),
    dedupeKey: `order:${userId}:${orderId}:${status}`,
    actionUrl: `/orders/${orderId}`,
    meta: { orderId, status },
  });
}

/**
 * Idempotent reconciliation of C3.2 restock alerts (`due_soon` and `overdue` only).
 * Skips `learning` and `unavailable` items. Safe to call repeatedly without creating duplicates.
 */
export function reconcileRestockNotifications(
  userId: string,
  opts: { storeId?: number | null; now?: Date; maxBatch?: number } = {},
): { createdCount: number } {
  const prefs = getNotificationPreferences(userId);
  if (!prefs.restockEnabled) return { createdCount: 0 };

  const predictions = getSmartRestockPredictions(userId, {
    storeId: opts.storeId ?? null,
    includeAll: false,
    now: opts.now,
  });

  const maxBatch = opts.maxBatch ?? 20;
  let createdCount = 0;

  for (const p of predictions.slice(0, maxBatch)) {
    if (p.status !== "due_soon" && p.status !== "overdue") continue;
    const isOverdue = p.status === "overdue";
    const title = isOverdue ? `${p.name} may be overdue` : `${p.name} due soon`;
    const dedupeKey = `restock:${userId}:${p.productId}:${p.variantId}:${p.status}:${p.lastPurchasedAt.slice(0, 10)}`;

    const res = createNotificationIdempotent({
      userId,
      category: "restock",
      title,
      body: p.explanation,
      dedupeKey,
      actionUrl: "/restock",
      meta: { productId: p.productId, variantId: p.variantId, status: p.status },
    });
    if (res.created) createdCount++;
  }

  return { createdCount };
}

/**
 * Idempotent reconciliation of C2 budget threshold alerts (70% caution, 90% high, 100% exceeded).
 * Uses `getFinancialInsights()` as single source of truth — never duplicates math.
 */
export function reconcileBudgetNotifications(
  userId: string,
  opts: { storeId?: number | null; now?: Date } = {},
): { createdCount: number } {
  const prefs = getNotificationPreferences(userId);
  if (!prefs.budgetEnabled) return { createdCount: 0 };

  const fin = getFinancialInsights(userId, { storeId: opts.storeId ?? null, now: opts.now });
  if (!fin.configured || fin.budgetAmount <= 0 || fin.orderCount === 0) {
    return { createdCount: 0 };
  }

  const pct = fin.percentUsed;
  let level: "caution" | "high" | "exceeded" | null = null;
  if (pct >= FINANCE_THRESHOLDS.exceededUtilizationPct || fin.remaining < 0) {
    level = "exceeded";
  } else if (pct >= FINANCE_THRESHOLDS.highUtilizationPct) {
    level = "high";
  } else if (pct >= FINANCE_THRESHOLDS.cautionUtilizationPct) {
    level = "caution";
  }

  if (!level) return { createdCount: 0 };

  const periodKey = fin.periodBounds.start.slice(0, 10);
  const title =
    level === "exceeded"
      ? `${fin.period === "weekly" ? "Weekly" : "Monthly"} budget exceeded`
      : `${pct}% of ${fin.period} budget used`;
  const body =
    level === "exceeded"
      ? `Committed spend is ₹${Math.round(Math.abs(fin.remaining)).toLocaleString("en-IN")} over your ₹${Math.round(fin.budgetAmount).toLocaleString("en-IN")} limit (${fin.periodBounds.label}).`
      : `₹${Math.round(fin.remaining).toLocaleString("en-IN")} remaining in your ${fin.period} budget (${fin.periodBounds.label}).`;

  const res = createNotificationIdempotent({
    userId,
    category: "budget",
    title,
    body,
    dedupeKey: `budget:${userId}:${fin.period}:${periodKey}:${level}`,
    actionUrl: "/budget",
    meta: { period: fin.period, level, percentUsed: pct },
  });

  return { createdCount: res.created ? 1 : 0 };
}

/** Count unread, non-dismissed, non-expired notifications strictly for `userId`. */
export function getUnreadCount(userId: string): number {
  const sqlite = getSqlite();
  const nowIso = new Date().toISOString();
  const row = sqlite
    .prepare(
      `SELECT COUNT(*) as c FROM in_app_notifications
       WHERE user_id = ? AND read = 0 AND dismissed = 0
         AND (expires_at IS NULL OR expires_at > ?)`,
    )
    .get(userId, nowIso) as { c: number };
  return Number(row.c) || 0;
}

/** Bounded, paginated notification listing with category and unread filters. */
export function listNotifications(
  userId: string,
  opts: {
    category?: NotificationCategory | "all";
    unreadOnly?: boolean;
    limit?: number;
    offset?: number;
  } = {},
): { notifications: NotificationView[]; unreadCount: number; hasMore: boolean } {
  const sqlite = getSqlite();
  const nowIso = new Date().toISOString();
  const limit = Math.min(50, Math.max(1, opts.limit ?? 20));
  const offset = Math.max(0, opts.offset ?? 0);

  const clauses = [`user_id = ?`, `dismissed = 0`, `(expires_at IS NULL OR expires_at > ?)`];
  const args: (string | number)[] = [userId, nowIso];

  if (opts.unreadOnly) {
    clauses.push(`read = 0`);
  }
  if (opts.category && opts.category !== "all") {
    if (opts.category === "orders") {
      clauses.push(`type IN ('orders', 'order')`);
    } else {
      clauses.push(`type = ?`);
      args.push(opts.category);
    }
  }

  const rows = sqlite
    .prepare(
      `SELECT id, type, title, body, action_url, read, read_at, dismissed, created_at, expires_at
       FROM in_app_notifications
       WHERE ${clauses.join(" AND ")}
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...args, limit + 1, offset) as {
    id: number;
    type: string;
    title: string;
    body: string;
    action_url: string | null;
    read: number;
    read_at: string | null;
    dismissed: number;
    created_at: string;
    expires_at: string | null;
  }[];

  const hasMore = rows.length > limit;
  const slice = rows.slice(0, limit);

  return {
    notifications: slice.map((r) => ({
      id: r.id,
      category: normalizeCategory(r.type),
      title: r.title,
      body: r.body,
      actionUrl: sanitizeActionUrl(r.action_url),
      read: Boolean(r.read),
      readAt: r.read_at,
      dismissed: Boolean(r.dismissed),
      createdAt: r.created_at,
      expiresAt: r.expires_at,
    })),
    unreadCount: getUnreadCount(userId),
    hasMore,
  };
}

/** Mark one notification as read after strict ownership check. */
export function markNotificationRead(userId: string, id: number): boolean {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .update(schema.inAppNotifications)
    .set({ read: true, readAt: now })
    .where(and(eq(schema.inAppNotifications.id, id), eq(schema.inAppNotifications.userId, userId)))
    .run();
  return res.changes === 1;
}

/** Mark all unread notifications as read for the authenticated user. */
export function markAllNotificationsRead(userId: string): number {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .update(schema.inAppNotifications)
    .set({ read: true, readAt: now })
    .where(and(eq(schema.inAppNotifications.userId, userId), eq(schema.inAppNotifications.read, false)))
    .run();
  return res.changes;
}

/** Dismiss a notification (hides from center while preserving history). */
export function dismissNotification(userId: string, id: number): boolean {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .update(schema.inAppNotifications)
    .set({ dismissed: true, read: true, readAt: now })
    .where(and(eq(schema.inAppNotifications.id, id), eq(schema.inAppNotifications.userId, userId)))
    .run();
  return res.changes === 1;
}

export { DEFAULT_TIMEZONE };
