import "server-only";
import crypto from "node:crypto";
import { and, asc, desc, eq, lt } from "drizzle-orm";
import { priceCartAt, resolveLocation } from "./catalog";
import { ORDER_SIM_SECONDS } from "./config";
import { getDb, getSqlite, schema } from "./db";
import { simulateStatus, STAGE_TEXT, STAGES } from "./orderSim";
import { notifyOrderStatus } from "./notifications";
import { recordPurchasesAndUpdateRestock, recalculateRestockAfterCancellation } from "./replenishment";
import type { Bill, CartLine, OrderStatus } from "./types";

export class CheckoutError extends Error {
  constructor(
    message: string,
    public code: "not_serviceable" | "cart_empty" | "cart_changed" | "bad_address" | "session_invalid" | "insufficient_stock",
    public extra?: unknown,
  ) {
    super(message);
  }
}

export async function createPaymentSession(
  userId: string,
  addressId: number,
  lines: CartLine[],
  opts: { tip?: number; donate?: boolean },
) {
  const db = getDb();
  const address = db
    .select()
    .from(schema.addresses)
    .where(and(eq(schema.addresses.id, addressId), eq(schema.addresses.userId, userId)))
    .get();
  if (!address) throw new CheckoutError("Address not found", "bad_address");

  const loc = await resolveLocation(address.lat, address.lng);
  if (!loc.store) throw new CheckoutError("We don't deliver to this address yet", "not_serviceable");

  const priced = await priceCartAt(loc.store.id, lines, opts);
  if (priced.bill.lines.length === 0) throw new CheckoutError("Your cart is empty at this store", "cart_empty", priced);
  if (priced.dropped.length > 0 || priced.outcomes.some((o) => o.status === "capped")) {
    throw new CheckoutError("Some items changed at this store", "cart_changed", priced);
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60_000).toISOString();
  const sessionId = crypto.randomUUID();

  db.insert(schema.paymentSessions)
    .values({
      id: sessionId,
      userId,
      storeId: loc.store.id,
      addressId,
      lines: JSON.stringify(priced.bill.lines.map((l) => ({ variant_id: l.variantId, qty: l.qty }))),
      bill: JSON.stringify(priced.bill),
      amount: priced.bill.grandTotal,
      status: "open",
      expiresAt,
      createdAt: now.toISOString(),
    })
    .run();

  return {
    sessionId,
    amount: priced.bill.grandTotal,
    expiresAt,
    bill: priced.bill,
    etaMinutes: loc.etaMinutes ?? 10,
  };
}

/**
 * Atomic SQLite transaction:
 * - Guards against double-spend with conditional `status = 'open'` update
 * - Decrements inventory conditionally
 * - Inserts order, order_lines, order_events, purchase_history & updates restock reminders atomically
 */
export async function payAndPlaceOrder(userId: string, sessionId: string, paymentMode: string) {
  const sqlite = getSqlite();
  const nowIso = new Date().toISOString();

  const tx = sqlite.transaction(() => {
    const s = sqlite
      .prepare(`SELECT * FROM payment_sessions WHERE id = ? AND user_id = ?`)
      .get(sessionId, userId) as
      | { id: string; store_id: number; address_id: number; bill: string; status: string; expires_at: string }
      | undefined;

    if (!s || s.status !== "open" || new Date(s.expires_at).getTime() < Date.now()) {
      throw new CheckoutError("Payment session expired. Please try again.", "session_invalid");
    }

    const updated = sqlite
      .prepare(`UPDATE payment_sessions SET status = 'paid' WHERE id = ? AND user_id = ? AND status = 'open'`)
      .run(sessionId, userId);
    if (updated.changes !== 1) {
      throw new CheckoutError("Payment session already processed.", "session_invalid");
    }

    const address = sqlite.prepare(`SELECT * FROM addresses WHERE id = ?`).get(s.address_id) as {
      label: string;
      line1: string;
      area: string;
      lat: number;
      lng: number;
    };
    const store = sqlite.prepare(`SELECT id, prep_minutes, stress_level FROM stores WHERE id = ?`).get(s.store_id) as {
      id: number;
      prep_minutes: number;
      stress_level: number;
    };
    const riders = sqlite.prepare(`SELECT id FROM riders`).all() as { id: number }[];
    const riderId = riders.length ? riders[Math.floor(Math.random() * riders.length)].id : null;
    const bill = JSON.parse(s.bill) as Bill;

    const etaMinutes = Math.max(8, (store?.prep_minutes ?? 4) + (store?.stress_level ?? 0) * 2 + 6);
    const info = sqlite
      .prepare(
        `INSERT INTO orders (user_id, store_id, address_snapshot, bill, payment_mode, status, rider_id, eta_minutes, placed_at)
         VALUES (?, ?, ?, ?, ?, 'placed', ?, ?, ?)`,
      )
      .run(
        userId,
        s.store_id,
        JSON.stringify({ label: address.label, line1: address.line1, area: address.area, lat: address.lat, lng: address.lng }),
        s.bill,
        paymentMode,
        riderId,
        etaMinutes,
        nowIso,
      );
    const orderId = Number(info.lastInsertRowid);

    const insertLine = sqlite.prepare(
      `INSERT INTO order_lines (order_id, variant_id, name, unit_label, emoji, qty, unit_price, mrp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const decInv = sqlite.prepare(
      `UPDATE inventory SET stock = stock - ? WHERE store_id = ? AND variant_id = ? AND stock >= ?`,
    );

    for (const l of bill.lines) {
      if (!Number.isInteger(l.qty) || l.qty <= 0) {
        throw new CheckoutError(`Invalid quantity for ${l.name}.`, "insufficient_stock", { variantId: l.variantId });
      }
      const stockResult = decInv.run(l.qty, s.store_id, l.variantId, l.qty);
      if (stockResult.changes !== 1) {
        throw new CheckoutError(`Insufficient stock for ${l.name}. Please update your cart and try again.`, "insufficient_stock", {
          variantId: l.variantId,
          name: l.name,
        });
      }
      insertLine.run(orderId, l.variantId, l.name, l.unit, l.emoji, l.qty, l.unitPrice, l.mrp);
    }

    sqlite
      .prepare(`INSERT INTO order_events (order_id, status, at, note) VALUES (?, 'placed', ?, ?)`)
      .run(orderId, nowIso, `Paid via ${paymentMode}`);

    recordPurchasesAndUpdateRestock(userId, orderId, bill.lines, nowIso);
    notifyOrderStatus(userId, orderId, "placed");
    return { orderId };
  });

  return tx.immediate();
}

export async function getOrder(userId: string, orderId: number) {
  const db = getDb();
  const o = db
    .select()
    .from(schema.orders)
    .where(and(eq(schema.orders.id, orderId), eq(schema.orders.userId, userId)))
    .get();
  if (!o) return null;

  const lines = db.select().from(schema.orderLines).where(eq(schema.orderLines.orderId, o.id)).all();
  let events = db
    .select()
    .from(schema.orderEvents)
    .where(eq(schema.orderEvents.orderId, o.id))
    .orderBy(asc(schema.orderEvents.at))
    .all();
  const store = db.select({ name: schema.stores.name }).from(schema.stores).where(eq(schema.stores.id, o.storeId)).get();
  const rider = o.riderId
    ? db.select({ name: schema.riders.name, rating: schema.riders.rating }).from(schema.riders).where(eq(schema.riders.id, o.riderId)).get()
    : null;

  let status = o.status as OrderStatus;
  let deliveredAt = o.deliveredAt;
  let refreshAfterMs: number | null = null;
  let minutesLeft = 0;

  if (status !== "cancelled") {
    const sim = simulateStatus(new Date(o.placedAt), new Date(), ORDER_SIM_SECONDS);
    refreshAfterMs = sim.refreshAfterMs;
    minutesLeft = sim.minutesLeft;
    if (STAGES.indexOf(sim.status) > STAGES.indexOf(status)) {
      const sqlite = getSqlite();
      const placed = new Date(o.placedAt).getTime();
      const simDeliveredAt = new Date(placed + (STAGES.length - 1) * ORDER_SIM_SECONDS * 1000).toISOString();

      // Advance simulated stages atomically inside an IMMEDIATE transaction so concurrent
      // GET requests cannot insert duplicate order_events rows.
      const advanceTx = sqlite.transaction(() => {
        const currentRow = sqlite
          .prepare(`SELECT status, delivered_at FROM orders WHERE id = ? AND user_id = ?`)
          .get(o.id, userId) as { status: string; delivered_at: string | null } | undefined;
        if (!currentRow || currentRow.status === "cancelled") return;

        const currentStatus = currentRow.status as OrderStatus;
        if (STAGES.indexOf(sim.status) <= STAGES.indexOf(currentStatus)) {
          status = currentStatus;
          deliveredAt = currentRow.delivered_at;
          return;
        }

        const existingRows = sqlite
          .prepare(`SELECT status FROM order_events WHERE order_id = ?`)
          .all(o.id) as { status: string }[];
        const existingStatuses = new Set(existingRows.map((r) => r.status));
        const newStages = STAGES.slice(STAGES.indexOf(currentStatus) + 1, sim.stageIndex + 1).filter(
          (st) => !existingStatuses.has(st),
        );

        const insertEvent = sqlite.prepare(
          `INSERT INTO order_events (order_id, status, at, note) VALUES (?, ?, ?, NULL)`,
        );
        for (const st of newStages) {
          const at = new Date(placed + STAGES.indexOf(st) * ORDER_SIM_SECONDS * 1000).toISOString();
          insertEvent.run(o.id, st, at);
          notifyOrderStatus(userId, o.id, st);
        }

        const nextDeliveredAt = sim.status === "delivered" ? simDeliveredAt : null;
        sqlite
          .prepare(`UPDATE orders SET status = ?, delivered_at = ? WHERE id = ? AND user_id = ?`)
          .run(sim.status, nextDeliveredAt, o.id, userId);

        status = sim.status;
        deliveredAt = nextDeliveredAt;
      });

      advanceTx.immediate();
      events = db
        .select()
        .from(schema.orderEvents)
        .where(eq(schema.orderEvents.orderId, o.id))
        .orderBy(asc(schema.orderEvents.at))
        .all();
    }
  }

  return {
    id: o.id,
    status,
    statusText: STAGE_TEXT[status],
    placedAt: o.placedAt,
    deliveredAt,
    bill: JSON.parse(o.bill) as Bill,
    paymentMode: o.paymentMode,
    address: JSON.parse(o.addressSnapshot) as { label: string; line1: string; area: string },
    storeName: store?.name ?? "",
    rider: rider ?? null,
    lines: lines.map((l) => ({
      variant_id: l.variantId,
      name: l.name,
      unit_label: l.unitLabel,
      emoji: l.emoji,
      qty: l.qty,
      unit_price: l.unitPrice,
    })),
    events: events.map((e) => ({ status: e.status as OrderStatus, at: e.at, note: e.note })),
    refreshAfterMs,
    minutesLeft,
  };
}

export type OrderView = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

export async function listOrders(userId: string, limit = 20, before?: string) {
  const db = getDb();
  const cond = before
    ? and(eq(schema.orders.userId, userId), lt(schema.orders.placedAt, before))
    : eq(schema.orders.userId, userId);

  const rows = db.select().from(schema.orders).where(cond).orderBy(desc(schema.orders.placedAt)).limit(limit).all();
  return rows.map((o) => {
    const lines = db
      .select({ name: schema.orderLines.name, emoji: schema.orderLines.emoji, qty: schema.orderLines.qty })
      .from(schema.orderLines)
      .where(eq(schema.orderLines.orderId, o.id))
      .all();
    return {
      id: o.id,
      status: o.status as OrderStatus,
      placedAt: o.placedAt,
      total: (JSON.parse(o.bill) as Bill).grandTotal,
      items: lines,
    };
  });
}

export type CancelOrderResult =
  | { ok: true; alreadyCancelled?: boolean }
  | { ok: false; reason: "not_found" | "too_late" };

export async function cancelOrder(userId: string, orderId: number): Promise<CancelOrderResult> {
  const sqlite = getSqlite();
  const now = new Date();
  const nowIso = now.toISOString();

  const tx = sqlite.transaction((): CancelOrderResult => {
    const row = sqlite
      .prepare(`SELECT id, store_id, status, placed_at FROM orders WHERE id = ? AND user_id = ?`)
      .get(orderId, userId) as { id: number; store_id: number; status: string; placed_at: string } | undefined;

    if (!row) return { ok: false, reason: "not_found" };

    // Idempotency: repeated cancellation requests do not mutate inventory, events, or restock state again.
    if (row.status === "cancelled") {
      return { ok: true, alreadyCancelled: true };
    }

    // Evaluate simulated fulfillment progress atomically inside the write transaction.
    const sim = simulateStatus(new Date(row.placed_at), now, ORDER_SIM_SECONDS);
    const effectiveStatus = STAGES.indexOf(sim.status) > STAGES.indexOf(row.status as OrderStatus) ? sim.status : (row.status as OrderStatus);
    if (effectiveStatus !== "placed" && effectiveStatus !== "confirmed") {
      return { ok: false, reason: "too_late" };
    }

    const updated = sqlite
      .prepare(`UPDATE orders SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status IN ('placed', 'confirmed')`)
      .run(orderId, userId);
    if (updated.changes !== 1) {
      const current = sqlite
        .prepare(`SELECT status FROM orders WHERE id = ? AND user_id = ?`)
        .get(orderId, userId) as { status: string } | undefined;
      if (current?.status === "cancelled") return { ok: true, alreadyCancelled: true };
      return { ok: false, reason: "too_late" };
    }

    sqlite
      .prepare(`INSERT INTO order_events (order_id, status, at, note) VALUES (?, 'cancelled', ?, 'Cancelled by customer')`)
      .run(orderId, nowIso);

    const lines = sqlite
      .prepare(`SELECT variant_id, qty FROM order_lines WHERE order_id = ?`)
      .all(orderId) as { variant_id: number; qty: number }[];
    const restock = sqlite.prepare(`UPDATE inventory SET stock = stock + ? WHERE store_id = ? AND variant_id = ?`);
    for (const l of lines) {
      restock.run(l.qty, row.store_id, l.variant_id);
    }

    // Preserve purchase_history for audit; recalculate/invalidate affected restock reminders.
    recalculateRestockAfterCancellation(userId, orderId, nowIso);
    notifyOrderStatus(userId, orderId, "cancelled");

    return { ok: true };
  });

  return tx.immediate();
}
