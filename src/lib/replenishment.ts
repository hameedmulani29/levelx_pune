import "server-only";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { getDb, schema } from "./db";
import { estimateInitialRestockDays } from "./goals-config";

export interface RestockView {
  id: number;
  productId: number;
  variantId: number;
  name: string;
  emoji: string;
  unitLabel: string;
  estimatedDays: number;
  userOverrideDays: number | null;
  estimateSource: "initial_estimate" | "history" | "user";
  lastPurchasedAt: string;
  nextRestockAt: string;
  daysUntilRestock: number;
  due: boolean;
  snoozedUntil: string | null;
  dismissed: boolean;
  disabled: boolean;
  message: string;
}

/**
 * Record purchased lines and recalculate restock estimates from purchase history (never guessing past user overrides).
 */
export function recordPurchasesAndUpdateRestock(
  userId: string,
  orderId: number,
  lines: { variantId: number; productId: number; name: string; unit: string; emoji: string; qty: number; unitPrice: number }[],
  purchasedAt = new Date().toISOString(),
) {
  const db = getDb();

  for (const l of lines) {
    const prod = db.select({ categoryId: schema.products.categoryId }).from(schema.products).where(eq(schema.products.id, l.productId)).get();
    if (!prod) continue;

    db.insert(schema.purchaseHistory)
      .values({
        userId,
        orderId,
        productId: l.productId,
        variantId: l.variantId,
        categoryId: prod.categoryId,
        name: l.name,
        unitLabel: l.unit,
        qty: l.qty,
        unitPrice: l.unitPrice,
        purchasedAt,
      })
      .run();

    // Calculate average days between repeat non-cancelled purchases of this product (if >= 2 purchases exist)
    const past = db
      .select({ purchasedAt: schema.purchaseHistory.purchasedAt })
      .from(schema.purchaseHistory)
      .innerJoin(schema.orders, eq(schema.purchaseHistory.orderId, schema.orders.id))
      .where(
        and(
          eq(schema.purchaseHistory.userId, userId),
          eq(schema.purchaseHistory.productId, l.productId),
          ne(schema.orders.status, "cancelled"),
        ),
      )
      .orderBy(asc(schema.purchaseHistory.purchasedAt))
      .all();

    let estimatedDays = estimateInitialRestockDays(l.name, l.unit);
    let estimateSource: "initial_estimate" | "history" = "initial_estimate";

    if (past.length >= 2) {
      const intervals: number[] = [];
      for (let i = 1; i < past.length; i++) {
        const diffDays = (new Date(past[i].purchasedAt).getTime() - new Date(past[i - 1].purchasedAt).getTime()) / 86_400_000;
        if (diffDays >= 1) intervals.push(diffDays);
      }
      if (intervals.length > 0) {
        const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        estimatedDays = Math.max(1, Math.min(180, Math.round(avg)));
        estimateSource = "history";
      }
    }

    const existing = db
      .select()
      .from(schema.restockItems)
      .where(and(eq(schema.restockItems.userId, userId), eq(schema.restockItems.productId, l.productId)))
      .get();

    const effectiveDays = existing?.userOverrideDays ?? estimatedDays;
    const finalSource = existing?.userOverrideDays ? "user" : estimateSource;
    const nextRestockAt = new Date(new Date(purchasedAt).getTime() + effectiveDays * 86_400_000).toISOString();

    if (existing) {
      db.update(schema.restockItems)
        .set({
          variantId: l.variantId,
          name: l.name,
          emoji: l.emoji,
          unitLabel: l.unit,
          estimatedDays,
          estimateSource: finalSource,
          lastPurchasedAt: purchasedAt,
          nextRestockAt,
          snoozedUntil: null,
          dismissed: false,
          updatedAt: purchasedAt,
        })
        .where(eq(schema.restockItems.id, existing.id))
        .run();
    } else {
      db.insert(schema.restockItems)
        .values({
          userId,
          productId: l.productId,
          variantId: l.variantId,
          name: l.name,
          emoji: l.emoji,
          unitLabel: l.unit,
          estimatedDays,
          userOverrideDays: null,
          estimateSource,
          lastPurchasedAt: purchasedAt,
          nextRestockAt,
          snoozedUntil: null,
          dismissed: false,
          disabled: false,
          updatedAt: purchasedAt,
        })
        .run();
    }
  }
}

export function getRestockReminders(userId: string, opts: { includeAll?: boolean } = {}): RestockView[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.restockItems)
    .where(eq(schema.restockItems.userId, userId))
    .orderBy(asc(schema.restockItems.nextRestockAt))
    .all();

  const now = Date.now();
  const out: RestockView[] = [];

  for (const r of rows) {
    if (!opts.includeAll && (r.disabled || r.dismissed)) continue;
    if (!opts.includeAll && r.snoozedUntil && new Date(r.snoozedUntil).getTime() > now) continue;

    const effectiveDays = r.userOverrideDays ?? r.estimatedDays;
    const daysUntil = Math.ceil((new Date(r.nextRestockAt).getTime() - now) / 86_400_000);
    const due = daysUntil <= 2;
    const sourceLabel =
      r.estimateSource === "user"
        ? "based on your schedule"
        : r.estimateSource === "history"
          ? "based on your past orders"
          : "initial estimate";

    const message =
      daysUntil <= 0
        ? `Your ${r.name.toLowerCase()} might be running low (${sourceLabel}).`
        : daysUntil <= 2
          ? `Restock ${r.name.toLowerCase()} in ~${daysUntil} day${daysUntil === 1 ? "" : "s"} (${sourceLabel}).`
          : `Estimated restock in ${daysUntil} days (${sourceLabel}).`;

    out.push({
      id: r.id,
      productId: r.productId,
      variantId: r.variantId,
      name: r.name,
      emoji: r.emoji,
      unitLabel: r.unitLabel,
      estimatedDays: effectiveDays,
      userOverrideDays: r.userOverrideDays,
      estimateSource: r.estimateSource as RestockView["estimateSource"],
      lastPurchasedAt: r.lastPurchasedAt,
      nextRestockAt: r.nextRestockAt,
      daysUntilRestock: daysUntil,
      due,
      snoozedUntil: r.snoozedUntil,
      dismissed: Boolean(r.dismissed),
      disabled: Boolean(r.disabled),
      message,
    });
  }
  return out;
}

export function updateRestockReminder(
  userId: string,
  id: number,
  action: {
    snoozeDays?: number;
    dismiss?: boolean;
    disabled?: boolean;
    overrideDays?: number;
  },
) {
  const db = getDb();
  const row = db
    .select()
    .from(schema.restockItems)
    .where(and(eq(schema.restockItems.id, id), eq(schema.restockItems.userId, userId)))
    .get();
  if (!row) return null;

  const now = new Date();
  const patch: Partial<typeof schema.restockItems.$inferInsert> = { updatedAt: now.toISOString() };

  if (action.snoozeDays != null && action.snoozeDays > 0) {
    patch.snoozedUntil = new Date(now.getTime() + Math.min(90, action.snoozeDays) * 86_400_000).toISOString();
  }
  if (action.dismiss !== undefined) patch.dismissed = action.dismiss;
  if (action.disabled !== undefined) patch.disabled = action.disabled;
  if (action.overrideDays != null && action.overrideDays >= 1 && action.overrideDays <= 365) {
    patch.userOverrideDays = Math.round(action.overrideDays);
    patch.estimateSource = "user";
    patch.nextRestockAt = new Date(new Date(row.lastPurchasedAt).getTime() + Math.round(action.overrideDays) * 86_400_000).toISOString();
    patch.dismissed = false;
    patch.snoozedUntil = null;
  }

  db.update(schema.restockItems).set(patch).where(and(eq(schema.restockItems.id, id), eq(schema.restockItems.userId, userId))).run();
  return getRestockReminders(userId, { includeAll: true }).find((r) => r.id === id) ?? null;
}

/**
 * Recalculate or invalidate restock reminders affected by a cancelled order.
 * Preserves all `purchase_history` rows for auditing while excluding cancelled orders
 * from active restock predictions. Must be called inside the cancellation transaction.
 */
export function recalculateRestockAfterCancellation(userId: string, orderId: number, nowIso = new Date().toISOString()) {
  const db = getDb();
  const affected = db
    .select({ productId: schema.purchaseHistory.productId })
    .from(schema.purchaseHistory)
    .where(and(eq(schema.purchaseHistory.userId, userId), eq(schema.purchaseHistory.orderId, orderId)))
    .all();

  const productIds = [...new Set(affected.map((a) => a.productId))];
  for (const productId of productIds) {
    const existing = db
      .select()
      .from(schema.restockItems)
      .where(and(eq(schema.restockItems.userId, userId), eq(schema.restockItems.productId, productId)))
      .get();
    if (!existing) continue;

    // Gather remaining non-cancelled purchases for this user + product
    const remaining = db
      .select({
        variantId: schema.purchaseHistory.variantId,
        name: schema.purchaseHistory.name,
        unitLabel: schema.purchaseHistory.unitLabel,
        purchasedAt: schema.purchaseHistory.purchasedAt,
      })
      .from(schema.purchaseHistory)
      .innerJoin(schema.orders, eq(schema.purchaseHistory.orderId, schema.orders.id))
      .where(
        and(
          eq(schema.purchaseHistory.userId, userId),
          eq(schema.purchaseHistory.productId, productId),
          ne(schema.orders.status, "cancelled"),
        ),
      )
      .orderBy(asc(schema.purchaseHistory.purchasedAt))
      .all();

    if (remaining.length === 0) {
      // No non-cancelled purchases remain: invalidate reminder without deleting historical record.
      db.update(schema.restockItems)
        .set({
          dismissed: true,
          snoozedUntil: null,
          updatedAt: nowIso,
        })
        .where(eq(schema.restockItems.id, existing.id))
        .run();
      continue;
    }

    const latest = remaining[remaining.length - 1];
    let estimatedDays = estimateInitialRestockDays(latest.name, latest.unitLabel);
    let estimateSource: "initial_estimate" | "history" = "initial_estimate";

    if (remaining.length >= 2) {
      const intervals: number[] = [];
      for (let i = 1; i < remaining.length; i++) {
        const diffDays = (new Date(remaining[i].purchasedAt).getTime() - new Date(remaining[i - 1].purchasedAt).getTime()) / 86_400_000;
        if (diffDays >= 1) intervals.push(diffDays);
      }
      if (intervals.length > 0) {
        const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        estimatedDays = Math.max(1, Math.min(180, Math.round(avg)));
        estimateSource = "history";
      }
    }

    const effectiveDays = existing.userOverrideDays ?? estimatedDays;
    const finalSource = existing.userOverrideDays ? "user" : estimateSource;
    const nextRestockAt = new Date(new Date(latest.purchasedAt).getTime() + effectiveDays * 86_400_000).toISOString();

    db.update(schema.restockItems)
      .set({
        variantId: latest.variantId,
        name: latest.name,
        unitLabel: latest.unitLabel,
        estimatedDays,
        estimateSource: finalSource,
        lastPurchasedAt: latest.purchasedAt,
        nextRestockAt,
        updatedAt: nowIso,
      })
      .where(eq(schema.restockItems.id, existing.id))
      .run();
  }
}

export function listInAppNotifications(userId: string) {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.inAppNotifications)
    .where(eq(schema.inAppNotifications.userId, userId))
    .orderBy(desc(schema.inAppNotifications.createdAt))
    .limit(20)
    .all();
  return rows;
}
