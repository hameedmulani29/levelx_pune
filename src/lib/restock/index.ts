import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "../db";
import {
  computeRestockPredictions,
  type CompletedPurchaseRecord,
  type LiveAvailabilityInfo,
  type ManualOverrideInfo,
  type RestockPrediction,
} from "./predictor";

export type { RestockPrediction, CompletedPurchaseRecord, ManualOverrideInfo, LiveAvailabilityInfo };
export type { RestockConfidence, RestockStatus } from "./predictor";

/**
 * Load completed (`delivered`), non-cancelled purchase history for a user,
 * merge persisted manual restock overrides, revalidate live store inventory/pricing,
 * and return deterministic, explainable restock predictions.
 */
export function getSmartRestockPredictions(
  userId: string,
  opts: { storeId?: number | null; includeAll?: boolean; now?: Date } = {},
): RestockPrediction[] {
  const db = getDb();

  // Strictly join `orders` and select only `delivered` orders (excludes cancelled & in-progress).
  const rows = db
    .select({
      orderId: schema.purchaseHistory.orderId,
      orderStatus: schema.orders.status,
      deliveredAt: schema.orders.deliveredAt,
      purchasedAt: schema.purchaseHistory.purchasedAt,
      productId: schema.purchaseHistory.productId,
      variantId: schema.purchaseHistory.variantId,
      name: schema.purchaseHistory.name,
      unitLabel: schema.purchaseHistory.unitLabel,
      qty: schema.purchaseHistory.qty,
      unitPrice: schema.purchaseHistory.unitPrice,
      emoji: schema.products.emoji,
    })
    .from(schema.purchaseHistory)
    .innerJoin(schema.orders, eq(schema.purchaseHistory.orderId, schema.orders.id))
    .innerJoin(schema.products, eq(schema.purchaseHistory.productId, schema.products.id))
    .where(and(eq(schema.purchaseHistory.userId, userId), eq(schema.orders.status, "delivered")))
    .all();

  const purchases: CompletedPurchaseRecord[] = rows.map((r) => ({
    orderId: r.orderId,
    orderStatus: r.orderStatus,
    productId: r.productId,
    variantId: r.variantId,
    name: r.name,
    unitLabel: r.unitLabel,
    emoji: r.emoji,
    qty: r.qty,
    unitPrice: Number(r.unitPrice),
    completedAt: r.deliveredAt ?? r.purchasedAt,
  }));

  // Load persisted manual overrides (user_override_days, snooze, dismiss, disable)
  const overrideRows = db
    .select()
    .from(schema.restockItems)
    .where(eq(schema.restockItems.userId, userId))
    .all();

  const overridesByProduct = new Map<number, ManualOverrideInfo>();
  for (const r of overrideRows) {
    overridesByProduct.set(r.productId, {
      reminderId: r.id,
      overrideDays: r.userOverrideDays,
      snoozedUntil: r.snoozedUntil,
      dismissed: Boolean(r.dismissed),
      disabled: Boolean(r.disabled),
    });
  }

  // Revalidate live store inventory & pricing in a single batched query (zero N+1)
  const storeId = opts.storeId ?? null;
  const liveByVariant = new Map<number, LiveAvailabilityInfo>();
  const variantIds = [...new Set(purchases.map((p) => p.variantId))];

  if (storeId && variantIds.length > 0) {
    const invRows = db
      .select({
        variantId: schema.inventory.variantId,
        price: schema.inventory.price,
        mrp: schema.variants.mrp,
        stock: schema.inventory.stock,
      })
      .from(schema.inventory)
      .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
      .where(and(eq(schema.inventory.storeId, storeId), inArray(schema.inventory.variantId, variantIds)))
      .all();

    for (const r of invRows) {
      liveByVariant.set(r.variantId, {
        available: r.stock > 0 && r.price > 0,
        currentPrice: r.price > 0 ? Number(r.price) : null,
        currentMrp: Number(r.mrp),
        stock: r.stock,
      });
    }
  }

  const all = computeRestockPredictions({
    purchases,
    overridesByProduct,
    liveByVariant,
    hasStoreSelected: Boolean(storeId),
    now: opts.now,
  });

  if (opts.includeAll) return all;

  const nowMs = (opts.now ?? new Date()).getTime();
  return all.filter((p) => {
    if (p.disabled || p.dismissed) return false;
    if (p.snoozedUntil && new Date(p.snoozedUntil).getTime() > nowMs) return false;
    return true;
  });
}
