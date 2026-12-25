import { DAY_MS, localDaysBetween, median, RESTOCK_CONFIG } from "./config";

export type RestockConfidence = "low" | "medium" | "high" | "manual";

export type RestockStatus = "learning" | "upcoming" | "due_soon" | "overdue" | "unavailable";

export interface CompletedPurchaseRecord {
  orderId: number;
  orderStatus: string;
  productId: number;
  variantId: number;
  name: string;
  unitLabel: string;
  emoji: string;
  qty: number;
  unitPrice: number;
  /** Prefer `delivered_at` when available; fall back to `purchased_at`. */
  completedAt: string;
}

export interface ManualOverrideInfo {
  reminderId: number;
  overrideDays: number | null;
  snoozedUntil: string | null;
  dismissed: boolean;
  disabled: boolean;
}

export interface LiveAvailabilityInfo {
  available: boolean;
  currentPrice: number | null;
  currentMrp: number | null;
  stock: number;
}

export interface RestockPrediction {
  reminderId: number | null;
  productId: number;
  variantId: number;
  name: string;
  unitLabel: string;
  emoji: string;
  status: RestockStatus;
  confidence: RestockConfidence;
  /** Source of the interval shown: observed history, explicit user override, or insufficient data. */
  estimateSource: "history" | "user" | "insufficient_history";
  predictionVersion: string;
  /** Total valid completed purchase orders for this exact variant. */
  completedPurchaseCount: number;
  /** Number of valid inter-purchase intervals observed. */
  observedIntervalCount: number;
  /** Robust median purchasing interval in days (null when insufficient history and no manual override). */
  typicalIntervalDays: number | null;
  /** Whether purchased quantities varied noticeably across orders. */
  quantityInconsistent: boolean;
  /** ISO date of most recent valid completed purchase. */
  lastPurchasedAt: string;
  /** ISO estimated next replenishment date (null when status is `learning` and no manual override exists). */
  estimatedNextRestockAt: string | null;
  /** Signed days until estimated replenishment (< 0 means overdue). Null when `learning`. */
  daysUntilRestock: number | null;
  /** Manual override days preserved separately from observed interval. */
  userOverrideDays: number | null;
  /** Whether the product is currently purchasable at the user's selected store. */
  available: boolean;
  /** Current live store price (null when store missing or product unavailable). */
  currentPrice: number | null;
  currentMrp: number | null;
  stock: number;
  snoozedUntil: string | null;
  dismissed: boolean;
  disabled: boolean;
  /** Clear, honest explanation of the estimate and uncertainty. */
  explanation: string;
}

/**
 * Pure deterministic prediction engine.
 *
 * Groups strictly by `(productId, variantId)` so pack sizes (e.g., 500 ml vs 1 L) are never mixed.
 * Uses only `delivered` (completed), non-cancelled orders with valid, non-future timestamps.
 * Never fabricates a predicted restock date from a single purchase.
 */
export function computeRestockPredictions(params: {
  purchases: CompletedPurchaseRecord[];
  overridesByProduct?: Map<number, ManualOverrideInfo>;
  liveByVariant?: Map<number, LiveAvailabilityInfo>;
  hasStoreSelected?: boolean;
  now?: Date;
}): RestockPrediction[] {
  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  const overridesByProduct = params.overridesByProduct ?? new Map<number, ManualOverrideInfo>();
  const liveByVariant = params.liveByVariant ?? new Map<number, LiveAvailabilityInfo>();

  // Filter strictly to completed (`delivered`), valid, non-future purchases.
  const validGroups = new Map<string, CompletedPurchaseRecord[]>();
  for (const p of params.purchases) {
    if (p.orderStatus !== "delivered") continue;
    if (!Number.isInteger(p.productId) || p.productId <= 0) continue;
    if (!Number.isInteger(p.variantId) || p.variantId <= 0) continue;
    if (!Number.isFinite(p.qty) || p.qty <= 0) continue;

    const ts = new Date(p.completedAt).getTime();
    if (!Number.isFinite(ts) || ts > nowMs + DAY_MS) continue; // reject invalid & clearly future dates

    const key = `${p.productId}:${p.variantId}`;
    const list = validGroups.get(key) ?? [];
    list.push(p);
    validGroups.set(key, list);
  }

  const predictions: RestockPrediction[] = [];

  for (const group of validGroups.values()) {
    // Sort chronologically ascending
    const sorted = [...group].sort((a, b) => new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime());
    const latest = sorted[sorted.length - 1];
    const override = overridesByProduct.get(latest.productId);
    const live = liveByVariant.get(latest.variantId);

    // Deduplicate same-order lines & compute inter-purchase intervals (in calendar days)
    const distinctPurchaseDates: { date: Date; qty: number }[] = [];
    const seenOrders = new Set<number>();
    for (const r of sorted) {
      if (seenOrders.has(r.orderId)) continue;
      seenOrders.add(r.orderId);
      distinctPurchaseDates.push({ date: new Date(r.completedAt), qty: r.qty });
    }

    const intervals: number[] = [];
    for (let i = 1; i < distinctPurchaseDates.length; i++) {
      const diffDays = localDaysBetween(distinctPurchaseDates[i - 1].date, distinctPurchaseDates[i].date);
      if (diffDays >= RESTOCK_CONFIG.minIntervalDays && diffDays <= RESTOCK_CONFIG.maxIntervalDays) {
        intervals.push(diffDays);
      }
    }

    // Check quantity consistency (e.g. buying 1 pack sometimes and 4 packs other times)
    const qtys = distinctPurchaseDates.map((d) => d.qty);
    const minQty = Math.min(...qtys);
    const maxQty = Math.max(...qtys);
    const quantityInconsistent = distinctPurchaseDates.length >= 2 && minQty > 0 && maxQty / minQty >= 2;

    // Median interval & relative spread (MAD / median)
    const medianInterval = intervals.length > 0 ? Math.max(1, Math.round(median(intervals))) : null;
    let relativeSpread = 1;
    if (medianInterval != null && intervals.length >= 2) {
      const deviations = intervals.map((x) => Math.abs(x - medianInterval));
      relativeSpread = median(deviations) / Math.max(1, medianInterval);
    }

    // Confidence thresholds (never invent arbitrary percentages)
    let confidence: RestockConfidence = "low";
    if (override?.overrideDays != null) {
      confidence = "manual";
    } else if (
      intervals.length >= RESTOCK_CONFIG.highConfidenceMinIntervals &&
      relativeSpread <= RESTOCK_CONFIG.highConfidenceMaxRelativeSpread &&
      !quantityInconsistent
    ) {
      confidence = "high";
    } else if (
      intervals.length >= RESTOCK_CONFIG.mediumConfidenceMinIntervals &&
      relativeSpread <= RESTOCK_CONFIG.mediumConfidenceMaxRelativeSpread
    ) {
      confidence = "medium";
    } else if (intervals.length >= 1) {
      confidence = "low";
    }

    const hasManualOverride = override?.overrideDays != null && override.overrideDays >= 1;
    const effectiveIntervalDays = hasManualOverride ? override!.overrideDays! : medianInterval;
    const estimateSource: RestockPrediction["estimateSource"] = hasManualOverride
      ? "user"
      : medianInterval != null
        ? "history"
        : "insufficient_history";

    let estimatedNextRestockAt: string | null = null;
    let daysUntilRestock: number | null = null;
    if (effectiveIntervalDays != null) {
      const lastDate = new Date(latest.completedAt);
      const nextDate = new Date(lastDate.getFullYear(), lastDate.getMonth(), lastDate.getDate() + effectiveIntervalDays, 0, 0, 0, 0);
      estimatedNextRestockAt = nextDate.toISOString();
      daysUntilRestock = localDaysBetween(now, nextDate);
    }

    // Availability & live pricing
    const available = params.hasStoreSelected ? Boolean(live?.available && live.stock > 0 && live.currentPrice != null && live.currentPrice > 0) : false;
    const currentPrice = params.hasStoreSelected && live?.currentPrice ? live.currentPrice : null;
    const currentMrp = params.hasStoreSelected && live?.currentMrp != null ? live.currentMrp : null;
    const stock = params.hasStoreSelected ? (live?.stock ?? 0) : 0;

    // Status determination
    let status: RestockStatus;
    if (params.hasStoreSelected && !available) {
      status = "unavailable";
    } else if (estimatedNextRestockAt == null || daysUntilRestock == null) {
      status = "learning";
    } else if (daysUntilRestock < 0) {
      status = "overdue";
    } else if (daysUntilRestock <= RESTOCK_CONFIG.dueSoonThresholdDays) {
      status = "due_soon";
    } else {
      status = "upcoming";
    }

    const explanation = buildExplanation({
      name: latest.name,
      completedCount: distinctPurchaseDates.length,
      intervalCount: intervals.length,
      medianInterval,
      effectiveIntervalDays,
      estimateSource,
      confidence,
      quantityInconsistent,
      daysUntilRestock,
      status,
      hasStoreSelected: Boolean(params.hasStoreSelected),
    });

    predictions.push({
      reminderId: override?.reminderId ?? null,
      productId: latest.productId,
      variantId: latest.variantId,
      name: latest.name,
      unitLabel: latest.unitLabel,
      emoji: latest.emoji,
      status,
      confidence,
      estimateSource,
      predictionVersion: RESTOCK_CONFIG.predictionVersion,
      completedPurchaseCount: distinctPurchaseDates.length,
      observedIntervalCount: intervals.length,
      typicalIntervalDays: medianInterval,
      quantityInconsistent,
      lastPurchasedAt: latest.completedAt,
      estimatedNextRestockAt,
      daysUntilRestock,
      userOverrideDays: override?.overrideDays ?? null,
      available,
      currentPrice,
      currentMrp,
      stock,
      snoozedUntil: override?.snoozedUntil ?? null,
      dismissed: Boolean(override?.dismissed),
      disabled: Boolean(override?.disabled),
      explanation,
    });
  }

  // Sort: overdue first, then due_soon, upcoming, learning, unavailable; then soonest date.
  const statusRank: Record<RestockStatus, number> = {
    overdue: 0,
    due_soon: 1,
    upcoming: 2,
    learning: 3,
    unavailable: 4,
  };

  return predictions.sort((a, b) => {
    const rDiff = statusRank[a.status] - statusRank[b.status];
    if (rDiff !== 0) return rDiff;
    if (a.daysUntilRestock != null && b.daysUntilRestock != null) {
      return a.daysUntilRestock - b.daysUntilRestock;
    }
    return new Date(b.lastPurchasedAt).getTime() - new Date(a.lastPurchasedAt).getTime();
  });
}

function buildExplanation(p: {
  name: string;
  completedCount: number;
  intervalCount: number;
  medianInterval: number | null;
  effectiveIntervalDays: number | null;
  estimateSource: RestockPrediction["estimateSource"];
  confidence: RestockConfidence;
  quantityInconsistent: boolean;
  daysUntilRestock: number | null;
  status: RestockStatus;
  hasStoreSelected: boolean;
}): string {
  if (p.hasStoreSelected && p.status === "unavailable") {
    return `${p.name} is currently unavailable at your selected store.`;
  }
  if (p.estimateSource === "user" && p.effectiveIntervalDays != null) {
    if (p.daysUntilRestock != null && p.daysUntilRestock < 0) {
      return `Your custom ${p.effectiveIntervalDays}-day reminder is overdue by ${Math.abs(p.daysUntilRestock)} day${Math.abs(p.daysUntilRestock) === 1 ? "" : "s"}.`;
    }
    return `Following your manual ${p.effectiveIntervalDays}-day reminder schedule.`;
  }
  if (p.estimateSource === "insufficient_history" || p.medianInterval == null) {
    return `Zuno is still learning your shopping pattern for this pack size (${p.completedCount} completed purchase${p.completedCount === 1 ? "" : "s"} so far).`;
  }

  const base = `Based on ${p.completedCount} completed purchases (${p.intervalCount} observed interval${p.intervalCount === 1 ? "" : "s"}), you typically reorder this pack size roughly every ${p.medianInterval} days.`;
  const caveat = p.quantityInconsistent
    ? " Quantities varied across orders, so confidence is reduced."
    : p.confidence === "low"
      ? " Limited history — estimate may shift as you shop."
      : "";

  if (p.daysUntilRestock != null && p.daysUntilRestock < 0) {
    return `${base} Estimated date passed ${Math.abs(p.daysUntilRestock)} day${Math.abs(p.daysUntilRestock) === 1 ? "" : "s"} ago.${caveat}`;
  }
  return `${base}${caveat}`;
}
