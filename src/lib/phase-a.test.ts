import Database from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: () => {},
  }),
}));

import { createUserRecord } from "./auth";
import { getBudgetSummary, saveBudget } from "./budget";
import { keywordSearch, resolveLocation } from "./catalog";
import { getDb, schema, setTestDatabase } from "./db";
import { seedCatalogue } from "./db/seed-core";
import { tooManyRequests } from "./http";
import { cancelOrder, CheckoutError, createPaymentSession, payAndPlaceOrder } from "./orders";
import { checkRateLimit, getRateLimitBucketCount, pruneExpiredRateLimits, resetRateLimiter } from "./rate-limit";
import { getRestockReminders } from "./replenishment";
import { validateRequestOrigin } from "./security";

let sqlite: Database.Database;

function createUserWithAddress(email: string) {
  const user = createUserRecord({ email, password: "Password123!", name: email.split("@")[0] });
  const db = getDb();
  const address = db
    .insert(schema.addresses)
    .values({
      userId: user.id,
      label: "Home",
      line1: "123 Gachibowli Road",
      area: "Gachibowli",
      lat: 17.4401,
      lng: 78.3489,
      createdAt: new Date().toISOString(),
    })
    .returning()
    .get();
  return { user, address };
}

function getStock(storeId: number, variantId: number): number {
  const row = sqlite
    .prepare(`SELECT stock FROM inventory WHERE store_id = ? AND variant_id = ?`)
    .get(storeId, variantId) as { stock: number };
  return row.stock;
}

function setStock(storeId: number, variantId: number, stock: number) {
  sqlite.prepare(`UPDATE inventory SET stock = ? WHERE store_id = ? AND variant_id = ?`).run(stock, storeId, variantId);
}

beforeEach(() => {
  sqlite = new Database(":memory:");
  setTestDatabase(sqlite);
  seedCatalogue(sqlite, { resetCatalogue: false });
  resetRateLimiter();
});

describe("Phase A — Order Cancellation & Data Integrity", () => {
  it("cancels an eligible order atomically, restores stock once, preserves history, and excludes from budget & restock", async () => {
    const { user, address } = createUserWithAddress("cancel@example.com");
    saveBudget(user.id, { period: "monthly", amount: 5000 });
    const loc = await resolveLocation(17.4401, 78.3489);
    const storeId = loc.store!.id;
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    setStock(storeId, milk.variantId, 10);

    const session = await createPaymentSession(user.id, address.id, [{ variantId: milk.variantId, qty: 2 }], {});
    const { orderId } = await payAndPlaceOrder(user.id, session.sessionId, "UPI");

    expect(getStock(storeId, milk.variantId)).toBe(8);
    const beforeCancelBudget = getBudgetSummary(user.id);
    expect(beforeCancelBudget.spent).toBeGreaterThan(0);
    expect(beforeCancelBudget.categorySpend.length).toBeGreaterThan(0);
    expect(beforeCancelBudget.recentPurchases.length).toBe(1);
    expect(getRestockReminders(user.id)).toHaveLength(1);

    const res = await cancelOrder(user.id, orderId);
    expect(res).toEqual({ ok: true });

    // Inventory restored exactly once
    expect(getStock(storeId, milk.variantId)).toBe(10);

    // Budget excludes cancelled order from spent, categorySpend, AND recentPurchases
    const afterCancelBudget = getBudgetSummary(user.id);
    expect(afterCancelBudget.spent).toBe(0);
    expect(afterCancelBudget.orderCount).toBe(0);
    expect(afterCancelBudget.categorySpend).toHaveLength(0);
    expect(afterCancelBudget.recentPurchases).toHaveLength(0);

    // Active restock reminder is invalidated
    expect(getRestockReminders(user.id)).toHaveLength(0);

    // Audit trail: purchase_history row is preserved (not deleted)
    const historyCount = (sqlite.prepare(`SELECT COUNT(*) as c FROM purchase_history WHERE order_id = ?`).get(orderId) as { c: number }).c;
    expect(historyCount).toBe(1);
    const orderRow = sqlite.prepare(`SELECT status FROM orders WHERE id = ?`).get(orderId) as { status: string };
    expect(orderRow.status).toBe("cancelled");
  });

  it("handles duplicate cancellation requests idempotently without double-restoring inventory", async () => {
    const { user, address } = createUserWithAddress("idem@example.com");
    const loc = await resolveLocation(17.4401, 78.3489);
    const storeId = loc.store!.id;
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    setStock(storeId, milk.variantId, 10);

    const session = await createPaymentSession(user.id, address.id, [{ variantId: milk.variantId, qty: 3 }], {});
    const { orderId } = await payAndPlaceOrder(user.id, session.sessionId, "Card");
    expect(getStock(storeId, milk.variantId)).toBe(7);

    const first = await cancelOrder(user.id, orderId);
    const second = await cancelOrder(user.id, orderId);
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true, alreadyCancelled: true });

    // Inventory restored only once (back to 10, not 13)
    expect(getStock(storeId, milk.variantId)).toBe(10);
    const cancelEvents = (
      sqlite.prepare(`SELECT COUNT(*) as c FROM order_events WHERE order_id = ? AND status = 'cancelled'`).get(orderId) as { c: number }
    ).c;
    expect(cancelEvents).toBe(1);
  });

  it("rejects cancellation for ineligible statuses and other users", async () => {
    const owner = createUserWithAddress("owner@example.com");
    const other = createUserWithAddress("other@example.com");
    const loc = await resolveLocation(17.4401, 78.3489);
    const storeId = loc.store!.id;
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    setStock(storeId, milk.variantId, 10);

    const session = await createPaymentSession(owner.user.id, owner.address.id, [{ variantId: milk.variantId, qty: 1 }], {});
    const { orderId } = await payAndPlaceOrder(owner.user.id, session.sessionId, "UPI");

    // Unauthorized user cannot cancel
    const unauth = await cancelOrder(other.user.id, orderId);
    expect(unauth).toEqual({ ok: false, reason: "not_found" });
    expect(getStock(storeId, milk.variantId)).toBe(9);

    // Move to packing -> cannot cancel
    sqlite.prepare(`UPDATE orders SET status = 'packing' WHERE id = ?`).run(orderId);
    const late = await cancelOrder(owner.user.id, orderId);
    expect(late).toEqual({ ok: false, reason: "too_late" });
    expect(getStock(storeId, milk.variantId)).toBe(9);
  });

  it("recalculates restock reminder from remaining non-cancelled order when a newer order is cancelled", async () => {
    const { user, address } = createUserWithAddress("recalc@example.com");
    const loc = await resolveLocation(17.4401, 78.3489);
    const storeId = loc.store!.id;
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    setStock(storeId, milk.variantId, 20);

    // Order 1 (active)
    const s1 = await createPaymentSession(user.id, address.id, [{ variantId: milk.variantId, qty: 1 }], {});
    const o1 = await payAndPlaceOrder(user.id, s1.sessionId, "UPI");
    const earlierDate = new Date(Date.now() - 5 * 86_400_000).toISOString();
    sqlite.prepare(`UPDATE orders SET placed_at = ? WHERE id = ?`).run(earlierDate, o1.orderId);
    sqlite.prepare(`UPDATE purchase_history SET purchased_at = ? WHERE order_id = ?`).run(earlierDate, o1.orderId);

    // Order 2 (will be cancelled)
    const s2 = await createPaymentSession(user.id, address.id, [{ variantId: milk.variantId, qty: 1 }], {});
    const o2 = await payAndPlaceOrder(user.id, s2.sessionId, "UPI");

    const cancelRes = await cancelOrder(user.id, o2.orderId);
    expect(cancelRes).toEqual({ ok: true });

    const reminders = getRestockReminders(user.id);
    expect(reminders).toHaveLength(1);
    expect(reminders[0].lastPurchasedAt).toBe(earlierDate);
    expect(reminders[0].estimateSource).toBe("initial_estimate");
  });

  it("rolls back entire cancellation transaction when a DB write fails mid-flight", async () => {
    const { user, address } = createUserWithAddress("rollback@example.com");
    const loc = await resolveLocation(17.4401, 78.3489);
    const storeId = loc.store!.id;
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    setStock(storeId, milk.variantId, 10);

    const session = await createPaymentSession(user.id, address.id, [{ variantId: milk.variantId, qty: 2 }], {});
    const { orderId } = await payAndPlaceOrder(user.id, session.sessionId, "UPI");

    // Simulate failure during cancellation event insert via SQLite trigger
    sqlite.exec(`
      CREATE TRIGGER fail_cancel_event
      BEFORE INSERT ON order_events
      WHEN NEW.status = 'cancelled'
      BEGIN
        SELECT RAISE(ABORT, 'simulated failure');
      END;
    `);

    await expect(cancelOrder(user.id, orderId)).rejects.toThrow("simulated failure");

    // Order status and inventory must be completely unchanged
    const orderRow = sqlite.prepare(`SELECT status FROM orders WHERE id = ?`).get(orderId) as { status: string };
    expect(orderRow.status).toBe("placed");
    expect(getStock(storeId, milk.variantId)).toBe(8);
    expect(getRestockReminders(user.id)).toHaveLength(1);
  });
});

describe("Phase A — Inventory Concurrency & Overselling Prevention", () => {
  it("rejects checkout when stock is insufficient and never drives inventory negative", async () => {
    const { user, address } = createUserWithAddress("stock@example.com");
    const loc = await resolveLocation(17.4401, 78.3489);
    const storeId = loc.store!.id;
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    setStock(storeId, milk.variantId, 5);

    const session = await createPaymentSession(user.id, address.id, [{ variantId: milk.variantId, qty: 3 }], {});
    // Simulate another buyer reducing stock before payment completes
    setStock(storeId, milk.variantId, 1);

    await expect(payAndPlaceOrder(user.id, session.sessionId, "UPI")).rejects.toBeInstanceOf(CheckoutError);
    expect(getStock(storeId, milk.variantId)).toBe(1);

    const orderCount = (sqlite.prepare(`SELECT COUNT(*) as c FROM orders`).get() as { c: number }).c;
    const historyCount = (sqlite.prepare(`SELECT COUNT(*) as c FROM purchase_history`).get() as { c: number }).c;
    const psRow = sqlite.prepare(`SELECT status FROM payment_sessions WHERE id = ?`).get(session.sessionId) as { status: string };
    expect(orderCount).toBe(0);
    expect(historyCount).toBe(0);
    expect(psRow.status).toBe("open");
  });

  it("rolls back multi-item checkout completely if the second item runs out of stock", async () => {
    const { user, address } = createUserWithAddress("multi@example.com");
    const loc = await resolveLocation(17.4401, 78.3489);
    const storeId = loc.store!.id;
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    const paneer = (await keywordSearch(storeId, "paneer")).cards[0];
    expect(milk.variantId).not.toBe(paneer.variantId);

    setStock(storeId, milk.variantId, 5);
    setStock(storeId, paneer.variantId, 5);

    const session = await createPaymentSession(
      user.id,
      address.id,
      [
        { variantId: milk.variantId, qty: 2 },
        { variantId: paneer.variantId, qty: 3 },
      ],
      {},
    );

    // Second item becomes depleted before payment executes
    setStock(storeId, paneer.variantId, 1);

    await expect(payAndPlaceOrder(user.id, session.sessionId, "Card")).rejects.toMatchObject({
      code: "insufficient_stock",
    });

    // Item 1 stock MUST be rolled back to 5, item 2 remains 1, zero orders/history created
    expect(getStock(storeId, milk.variantId)).toBe(5);
    expect(getStock(storeId, paneer.variantId)).toBe(1);
    expect((sqlite.prepare(`SELECT COUNT(*) as c FROM orders`).get() as { c: number }).c).toBe(0);
    expect((sqlite.prepare(`SELECT COUNT(*) as c FROM order_lines`).get() as { c: number }).c).toBe(0);
    expect((sqlite.prepare(`SELECT COUNT(*) as c FROM purchase_history`).get() as { c: number }).c).toBe(0);
  });

  it("prevents overselling across competing payment sessions", async () => {
    const buyerA = createUserWithAddress("buyera@example.com");
    const buyerB = createUserWithAddress("buyerb@example.com");
    const loc = await resolveLocation(17.4401, 78.3489);
    const storeId = loc.store!.id;
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    setStock(storeId, milk.variantId, 2);

    const sA = await createPaymentSession(buyerA.user.id, buyerA.address.id, [{ variantId: milk.variantId, qty: 2 }], {});
    const sB = await createPaymentSession(buyerB.user.id, buyerB.address.id, [{ variantId: milk.variantId, qty: 2 }], {});

    const results = await Promise.allSettled([
      payAndPlaceOrder(buyerA.user.id, sA.sessionId, "UPI"),
      payAndPlaceOrder(buyerB.user.id, sB.sessionId, "UPI"),
    ]);

    const succeeded = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");
    expect(succeeded).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(getStock(storeId, milk.variantId)).toBe(0);
  });
});

describe("Phase A — CSRF / Origin Validation", () => {
  const env = { NODE_ENV: "production", APP_ORIGIN: "https://zuno.app", INTERNAL_API_TOKEN: "test-internal-secret" };

  it("allows valid application Origin and rejects untrusted external Origin", () => {
    const valid = new Request("https://zuno.app/api/checkout/pay", {
      method: "POST",
      headers: { origin: "https://zuno.app" },
    });
    expect(validateRequestOrigin(valid, env)).toEqual({ allowed: true });

    const invalid = new Request("https://zuno.app/api/checkout/pay", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    expect(validateRequestOrigin(invalid, env)).toEqual({ allowed: false, reason: "untrusted_origin" });
  });

  it("allows any localhost port in development, but not in production", () => {
    const devEnv = { NODE_ENV: "development" };
    const devRequest = new Request("http://localhost:63172/api/auth/signup", {
      method: "POST",
      headers: { origin: "http://localhost:63172" },
    });
    expect(validateRequestOrigin(devRequest, devEnv)).toEqual({ allowed: true });

    const devExternal = new Request("http://localhost:63172/api/auth/signup", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    expect(validateRequestOrigin(devExternal, devEnv)).toEqual({ allowed: false, reason: "untrusted_origin" });

    const prodRequest = new Request("http://localhost:63172/api/auth/signup", {
      method: "POST",
      headers: { origin: "http://localhost:63172" },
    });
    expect(validateRequestOrigin(prodRequest, env)).toEqual({ allowed: false, reason: "untrusted_origin" });
  });

  it("does not blindly trust spoofed Host headers", () => {
    const spoofed = new Request("https://evil.example/api/budget", {
      method: "PUT",
      headers: { host: "evil.example", origin: "https://evil.example" },
    });
    expect(validateRequestOrigin(spoofed, env)).toEqual({ allowed: false, reason: "untrusted_origin" });
  });

  it("rejects missing Origin unless explicit same-origin or valid internal token is present", () => {
    const missing = new Request("https://zuno.app/api/orders/1", { method: "POST" });
    expect(validateRequestOrigin(missing, env)).toEqual({ allowed: false, reason: "missing_origin" });

    const sameOriginFetch = new Request("https://zuno.app/api/orders/1", {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin" },
    });
    expect(validateRequestOrigin(sameOriginFetch, env)).toEqual({ allowed: true });

    const internalOk = new Request("https://zuno.app/api/orders/1", {
      method: "POST",
      headers: { authorization: "Bearer test-internal-secret" },
    });
    expect(validateRequestOrigin(internalOk, env)).toEqual({ allowed: true });

    const internalBad = new Request("https://zuno.app/api/orders/1", {
      method: "POST",
      headers: { authorization: "Bearer wrong-secret" },
    });
    expect(validateRequestOrigin(internalBad, env)).toEqual({ allowed: false, reason: "missing_origin" });
  });

  it("blocks cross-site Sec-Fetch-Site and leaves GET/HEAD untouched", () => {
    const crossSite = new Request("https://zuno.app/api/account", {
      method: "DELETE",
      headers: { origin: "https://zuno.app", "sec-fetch-site": "cross-site" },
    });
    expect(validateRequestOrigin(crossSite, env)).toEqual({ allowed: false, reason: "cross_site" });

    const getReq = new Request("https://zuno.app/api/orders/1", { method: "GET" });
    const headReq = new Request("https://zuno.app/api/health", { method: "HEAD" });
    expect(validateRequestOrigin(getReq, env)).toEqual({ allowed: true });
    expect(validateRequestOrigin(headReq, env)).toEqual({ allowed: true });
  });
});

describe("Phase A — Bounded Rate Limiter", () => {
  it("enforces request limits and returns HTTP 429 with Retry-After", () => {
    expect(checkRateLimit("k1", 2, 1000, { now: 1000 }).allowed).toBe(true);
    expect(checkRateLimit("k1", 2, 1000, { now: 1100 }).allowed).toBe(true);
    const blocked = checkRateLimit("k1", 2, 1000, { now: 1200 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(1);

    const res = tooManyRequests(blocked.retryAfterSec);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("1");
  });

  it("cleans up expired entries and bounds bucket map size", () => {
    checkRateLimit("old-1", 5, 1000, { now: 1000 });
    checkRateLimit("old-2", 5, 1000, { now: 1000 });
    expect(getRateLimitBucketCount()).toBe(2);

    const removed = pruneExpiredRateLimits(5000);
    expect(removed).toBe(2);
    expect(getRateLimitBucketCount()).toBe(0);

    for (let i = 0; i < 20; i++) {
      checkRateLimit(`ip-${i}`, 5, 60_000, { now: 10_000 + i, maxBuckets: 5 });
    }
    expect(getRateLimitBucketCount()).toBeLessThanOrEqual(5);
  });
});
