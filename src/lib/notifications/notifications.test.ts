import Database from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let mockedCookieValue: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "tz_loc" && mockedCookieValue ? { value: mockedCookieValue } : undefined),
    set: () => {},
  }),
}));

let mockedUser: { id: string; email: string; name: string | null } | null = null;
vi.mock("../auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../auth")>();
  return {
    ...actual,
    currentUser: async () => mockedUser,
  };
});

import { PATCH as patchNotifRoute } from "@/app/api/notifications/[id]/route";
import { GET as getPrefsRoute, PUT as putPrefsRoute } from "@/app/api/notifications/preferences/route";
import { POST as readAllRoute } from "@/app/api/notifications/read-all/route";
import { GET as listNotifsRoute } from "@/app/api/notifications/route";
import { createUserRecord } from "../auth";
import { saveBudget } from "../budget";
import { keywordSearch, resolveLocation } from "../catalog";
import { applySchema, getDb, migrateInAppNotificationsSchema, schema, setTestDatabase } from "../db";
import { seedCatalogue } from "../db/seed-core";
import { computePeriodBounds } from "../finance/config";
import { cancelOrder, createPaymentSession, payAndPlaceOrder } from "../orders";
import { resetRateLimiter } from "../rate-limit";
import { recordPurchasesAndUpdateRestock } from "../replenishment";
import { validateRequestOrigin } from "../security";
import {
  calendarDaysBetweenInTimeZone,
  formatDateKeyInTimeZone,
  isValidTimeZone,
  zonedMidnightToUtc,
} from "../timezone";
import {
  createNotificationIdempotent,
  dismissNotification,
  getNotificationPreferences,
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notifyOrderStatus,
  reconcileBudgetNotifications,
  reconcileRestockNotifications,
  saveNotificationPreferences,
} from "./index";

let sqlite: Database.Database;
let storeId: number;

function createUserWithAddress(email: string) {
  const user = createUserRecord({ email, password: "Password123!", name: email.split("@")[0] });
  const address = getDb()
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

function insertOrderWithItem(params: {
  userId: string;
  grandTotal: number;
  status: string;
  placedAt: string;
  item?: { productId: number; variantId: number; name: string; unit: string; emoji: string; qty: number; unitPrice: number };
}) {
  const info = sqlite
    .prepare(
      `INSERT INTO orders (user_id, store_id, address_snapshot, bill, payment_mode, status, eta_minutes, placed_at, delivered_at)
       VALUES (?, ?, '{}', ?, 'UPI', ?, 10, ?, ?)`,
    )
    .run(
      params.userId,
      storeId,
      JSON.stringify({ grandTotal: params.grandTotal }),
      params.status,
      params.placedAt,
      params.status === "delivered" ? params.placedAt : null,
    );
  const orderId = Number(info.lastInsertRowid);
  if (params.item) {
    recordPurchasesAndUpdateRestock(params.userId, orderId, [params.item], params.placedAt);
  }
  return orderId;
}

beforeEach(async () => {
  sqlite = new Database(":memory:");
  setTestDatabase(sqlite);
  seedCatalogue(sqlite, { resetCatalogue: false });
  resetRateLimiter();
  mockedUser = null;
  mockedCookieValue = undefined;
  const loc = await resolveLocation(17.4401, 78.3489);
  storeId = loc.store!.id;
  mockedCookieValue = encodeURIComponent(
    JSON.stringify({ label: "Gachibowli", lat: 17.4401, lng: 78.3489, storeId, etaMinutes: 10 }),
  );
});

describe("Phase C3.3 — Timezone Utilities & Boundaries", () => {
  it("distinguishes UTC vs Asia/Kolkata date boundaries and handles DST accurately", () => {
    // 2026-05-31T19:00:00Z is already 2026-06-01 00:30 IST (Asia/Kolkata)!
    const instant = new Date("2026-05-31T19:00:00.000Z");
    expect(formatDateKeyInTimeZone(instant, "UTC")).toBe("2026-05-31");
    expect(formatDateKeyInTimeZone(instant, "Asia/Kolkata")).toBe("2026-06-01");

    const istMonth = computePeriodBounds("monthly", instant, "Asia/Kolkata");
    const utcMonth = computePeriodBounds("monthly", instant, "UTC");
    expect(istMonth.label).toContain("June");
    expect(utcMonth.label).toContain("May");

    // DST spring-forward in America/New_York (2025-03-09): midnight is UTC-5 (05:00Z), next day midnight is UTC-4 (04:00Z)
    const beforeDst = zonedMidnightToUtc(2025, 3, 9, "America/New_York");
    const afterDst = zonedMidnightToUtc(2025, 3, 10, "America/New_York");
    expect(beforeDst.toISOString()).toBe("2025-03-09T05:00:00.000Z");
    expect(afterDst.toISOString()).toBe("2025-03-10T04:00:00.000Z");
    expect(calendarDaysBetweenInTimeZone(beforeDst, afterDst, "America/New_York")).toBe(1);

    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus_Mons")).toBe(false);
  });
});

describe("Phase C3.3 — Order, Restock & Budget Notifications + Deduplication", () => {
  it("emits order placed and cancelled notifications strictly once on real transactions", async () => {
    const { user, address } = createUserWithAddress("ordnotif@example.com");
    const milk = (await keywordSearch(storeId, "milk")).cards[0];

    const session = await createPaymentSession(user.id, address.id, [{ variantId: milk.variantId, qty: 1 }], {});
    const { orderId } = await payAndPlaceOrder(user.id, session.sessionId, "UPI");

    // Retrying same order status notification is deduplicated
    expect(notifyOrderStatus(user.id, orderId, "placed").created).toBe(false);

    const afterPlace = listNotifications(user.id);
    expect(afterPlace.notifications).toHaveLength(1);
    expect(afterPlace.notifications[0].category).toBe("orders");
    expect(afterPlace.notifications[0].title).toBe("Order placed");

    // Failed checkout creates no notification
    await expect(payAndPlaceOrder(user.id, "non-existent-session", "UPI")).rejects.toThrow();
    expect(listNotifications(user.id).notifications).toHaveLength(1);

    // Cancellation emits exactly one cancelled notification (even when retried)
    expect(await cancelOrder(user.id, orderId)).toEqual({ ok: true });
    expect(await cancelOrder(user.id, orderId)).toEqual({ ok: true, alreadyCancelled: true });

    const afterCancel = listNotifications(user.id);
    expect(afterCancel.notifications).toHaveLength(2);
    expect(afterCancel.notifications.some((n) => n.title === "Order cancelled")).toBe(true);
  });

  it("emits restock due_soon / overdue alerts, ignores learning, and deduplicates repeats", async () => {
    const { user } = createUserWithAddress("rsnotif@example.com");
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    const oats = (await keywordSearch(storeId, "oats")).cards[0];
    const now = new Date();
    const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

    // Oats: only 1 purchase -> learning (must NOT notify)
    insertOrderWithItem({
      userId: user.id,
      grandTotal: oats.price,
      status: "delivered",
      placedAt: daysAgo(5),
      item: { productId: oats.productId, variantId: oats.variantId, name: oats.name, unit: oats.unit, emoji: oats.emoji, qty: 1, unitPrice: oats.price },
    });

    // Milk: 2 purchases 10 days apart, last was 13 days ago -> overdue
    insertOrderWithItem({
      userId: user.id,
      grandTotal: milk.price,
      status: "delivered",
      placedAt: daysAgo(23),
      item: { productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 1, unitPrice: milk.price },
    });
    insertOrderWithItem({
      userId: user.id,
      grandTotal: milk.price,
      status: "delivered",
      placedAt: daysAgo(13),
      item: { productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 1, unitPrice: milk.price },
    });

    const r1 = reconcileRestockNotifications(user.id, { storeId, now });
    expect(r1.createdCount).toBe(1);

    // Repeat reconciliation produces 0 duplicates
    const r2 = reconcileRestockNotifications(user.id, { storeId, now });
    expect(r2.createdCount).toBe(0);

    const list = listNotifications(user.id, { category: "restock" });
    expect(list.notifications).toHaveLength(1);
    expect(list.notifications[0].title.toLowerCase()).toContain("overdue");
  });

  it("emits budget threshold alerts once per period/level and respects disabled preferences", () => {
    const u = createUserRecord({ email: "bnotif@example.com", password: "Password123!" });
    saveBudget(u.id, { period: "monthly", amount: 1000 });
    insertOrderWithItem({ userId: u.id, grandTotal: 750, status: "delivered", placedAt: new Date().toISOString() });

    expect(reconcileBudgetNotifications(u.id).createdCount).toBe(1);
    expect(reconcileBudgetNotifications(u.id).createdCount).toBe(0); // deduplicated

    const list = listNotifications(u.id, { category: "budget" });
    expect(list.notifications).toHaveLength(1);
    expect(list.notifications[0].title).toContain("75%");

    // Disable budget alerts -> historical notification retained, new level suppressed
    const updatedPrefs = saveNotificationPreferences(u.id, { budgetEnabled: false });
    expect(updatedPrefs.budgetEnabled).toBe(false);
    expect(updatedPrefs.ordersEnabled).toBe(true); // preserved!
    expect(listNotifications(u.id, { category: "budget" }).notifications).toHaveLength(1); // retained

    insertOrderWithItem({ userId: u.id, grandTotal: 400, status: "delivered", placedAt: new Date().toISOString() });
    expect(reconcileBudgetNotifications(u.id).createdCount).toBe(0); // suppressed
  });
});

describe("Phase C3.3 — Lifecycle, Pagination, Preferences & Security", () => {
  it("supports pagination, mark read, mark all read, dismiss, and DB-level dedupe constraint", () => {
    const u = createUserRecord({ email: "life@example.com", password: "Password123!" });
    for (let i = 0; i < 5; i++) {
      createNotificationIdempotent({
        userId: u.id,
        category: "system",
        title: `Update ${i}`,
        body: `Body ${i}`,
        dedupeKey: `sys:${u.id}:${i}`,
      });
    }
    // Duplicate key rejected at DB layer
    expect(
      createNotificationIdempotent({
        userId: u.id,
        category: "system",
        title: "Dup",
        body: "Dup",
        dedupeKey: `sys:${u.id}:0`,
      }).created,
    ).toBe(false);

    const p1 = listNotifications(u.id, { limit: 2, offset: 0 });
    expect(p1.notifications).toHaveLength(2);
    expect(p1.hasMore).toBe(true);
    expect(p1.unreadCount).toBe(5);

    expect(markNotificationRead(u.id, p1.notifications[0].id)).toBe(true);
    expect(getUnreadCount(u.id)).toBe(4);

    expect(dismissNotification(u.id, p1.notifications[1].id)).toBe(true);
    expect(getUnreadCount(u.id)).toBe(3);

    expect(markAllNotificationsRead(u.id)).toBe(3);
    expect(getUnreadCount(u.id)).toBe(0);
  });

  it("enforces authentication, cross-user isolation, validation, and Origin protection on APIs", async () => {
    mockedUser = null;
    expect((await listNotifsRoute(new Request("http://localhost:3000/api/notifications"))).status).toBe(401);
    expect((await getPrefsRoute()).status).toBe(401);

    const alice = createUserRecord({ email: "alice-n@example.com", password: "Password123!" });
    const bob = createUserRecord({ email: "bob-n@example.com", password: "Password123!" });

    // Default prefs for existing user
    const defaults = getNotificationPreferences(alice.id);
    expect(defaults.restockEnabled).toBe(true);
    expect(defaults.ordersEnabled).toBe(true);
    expect(defaults.budgetEnabled).toBe(true);
    expect(defaults.systemEnabled).toBe(true);
    expect(defaults.timezone).toBe("Asia/Kolkata");

    const { id: aliceNotifId } = createNotificationIdempotent({
      userId: alice.id,
      category: "system",
      title: "Alice only",
      body: "Secret",
      dedupeKey: `sys:${alice.id}:only`,
    });

    // Bob cannot see or mutate Alice's notification
    mockedUser = { id: bob.id, email: bob.email, name: bob.name };
    const bobList = await (await listNotifsRoute(new Request("http://localhost:3000/api/notifications"))).json();
    expect(bobList.notifications).toHaveLength(0);

    const bobPatch = await patchNotifRoute(
      new Request(`http://localhost:3000/api/notifications/${aliceNotifId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ read: true }),
      }),
      { params: Promise.resolve({ id: String(aliceNotifId) }) },
    );
    expect(bobPatch.status).toBe(404);

    // Invalid timezone rejected
    mockedUser = { id: alice.id, email: alice.email, name: alice.name };
    const badTz = await putPrefsRoute(
      new Request("http://localhost:3000/api/notifications/preferences", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ timezone: "Invalid/Zone" }),
      }),
    );
    expect(badTz.status).toBe(400);

    // Valid read-all works
    const readAllRes = await readAllRoute();
    expect(readAllRes.status).toBe(200);

    // Origin protection preserved
    expect(
      validateRequestOrigin(
        new Request("http://localhost:3000/api/notifications/preferences", {
          method: "PUT",
          headers: { Origin: "https://evil.example.com" },
        }),
      ).allowed,
    ).toBe(false);
  });
});

describe("Phase E2 — Legacy in_app_notifications Migration & Conflict Handling", () => {
  it("rebuilds legacy CHECK schema, preserves all rows & metadata, is idempotent, and rejects invalid categories", () => {
    const legacy = new Database(":memory:");
    legacy.pragma("journal_mode = WAL");
    legacy.pragma("foreign_keys = ON");

    // Seed minimal users table + legacy in_app_notifications with old CHECK constraint
    legacy.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name TEXT,
        phone TEXT,
        created_at TEXT NOT NULL
      );
      INSERT INTO users (id, email, password_hash, created_at)
      VALUES ('u1', 'legacy1@example.com', 'salt:hash', '2026-01-01T00:00:00.000Z');
      INSERT INTO users (id, email, password_hash, created_at)
      VALUES ('u2', 'legacy2@example.com', 'salt:hash', '2026-01-01T00:00:00.000Z');

      CREATE TABLE in_app_notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK (type IN ('restock','budget','order','goal')),
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        meta TEXT NOT NULL DEFAULT '{}',
        read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      INSERT INTO in_app_notifications (id, user_id, type, title, body, meta, read, created_at) VALUES
        (10, 'u1', 'restock', 'Milk due', 'Buy milk', '{"productId":1}', 0, '2026-01-02T00:00:00.000Z'),
        (11, 'u1', 'budget', '70% used', 'Budget note', '{"pct":70}', 1, '2026-01-03T00:00:00.000Z'),
        (12, 'u1', 'order', 'Old order', 'Order note', '{"orderId":5}', 0, '2026-01-04T00:00:00.000Z'),
        (13, 'u2', 'goal', 'Goal tip', 'Goal note', '{"goalId":"eat_healthier"}', 1, '2026-01-05T00:00:00.000Z');
    `);

    // Confirm legacy schema rejects 'orders' and 'system' before migration
    expect(() =>
      legacy
        .prepare(
          `INSERT INTO in_app_notifications (user_id, type, title, body, created_at) VALUES ('u1', 'orders', 't', 'b', '2026-01-06T00:00:00.000Z')`,
        )
        .run(),
    ).toThrow(/CHECK constraint failed/i);

    // Run full schema migration
    applySchema(legacy);

    // Second run is strictly idempotent
    expect(migrateInAppNotificationsSchema(legacy)).toEqual({ migrated: false });

    // Verify all 4 legacy rows survived with exact IDs, ownership, read state, timestamps, and non-lossy legacyType
    const rows = legacy
      .prepare(`SELECT id, user_id, type, title, meta, read, created_at FROM in_app_notifications ORDER BY id`)
      .all() as { id: number; user_id: string; type: string; title: string; meta: string; read: number; created_at: string }[];

    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ id: 10, user_id: "u1", type: "restock", read: 0, created_at: "2026-01-02T00:00:00.000Z" });
    expect(rows[1]).toMatchObject({ id: 11, user_id: "u1", type: "budget", read: 1, created_at: "2026-01-03T00:00:00.000Z" });
    expect(rows[2]).toMatchObject({ id: 12, user_id: "u1", type: "orders", read: 0, created_at: "2026-01-04T00:00:00.000Z" });
    expect(JSON.parse(rows[2].meta)).toEqual({ orderId: 5, legacyType: "order" });
    expect(rows[3]).toMatchObject({ id: 13, user_id: "u2", type: "system", read: 1, created_at: "2026-01-05T00:00:00.000Z" });
    expect(JSON.parse(rows[3].meta)).toEqual({ goalId: "eat_healthier", legacyType: "goal" });

    // Verify integrity & FK checks
    expect(legacy.pragma("integrity_check")).toEqual([{ integrity_check: "ok" }]);
    expect(legacy.pragma("foreign_key_check")).toEqual([]);

    // Swap active DB handle to the migrated legacy DB and verify canonical writes + conflict handling
    setTestDatabase(legacy);

    const o1 = createNotificationIdempotent({
      userId: "u1",
      category: "orders",
      title: "Order placed",
      body: "Placed #99",
      dedupeKey: "order:u1:99:placed",
    });
    expect(o1.created).toBe(true);
    expect(o1.id).toBeGreaterThan(13); // AUTOINCREMENT preserved

    // Duplicate dedupe_key is cleanly ignored
    const o1Dup = createNotificationIdempotent({
      userId: "u1",
      category: "orders",
      title: "Order placed dup",
      body: "Dup",
      dedupeKey: "order:u1:99:placed",
    });
    expect(o1Dup.created).toBe(false);

    // System notification persists
    const s1 = createNotificationIdempotent({
      userId: "u1",
      category: "system",
      title: "System update",
      body: "Hello",
      dedupeKey: "sys:u1:1",
    });
    expect(s1.created).toBe(true);

    // Invalid category MUST throw at the service layer AND at the DB CHECK layer (never silently dropped)
    expect(() =>
      createNotificationIdempotent({
        userId: "u1",
        category: "invalid_category" as "system",
        title: "Bad",
        body: "Bad",
        dedupeKey: "bad:u1:1",
      }),
    ).toThrow(/Invalid notification category/i);
    expect(() =>
      legacy
        .prepare(
          `INSERT INTO in_app_notifications (user_id, type, title, body, dedupe_key, created_at)
           VALUES ('u1', 'invalid_category', 'Bad', 'Bad', 'bad:db:1', '2026-01-07T00:00:00.000Z')
           ON CONFLICT(dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
        )
        .run(),
    ).toThrow(/CHECK constraint failed/i);

    // ON DELETE CASCADE still works on rebuilt table
    legacy.prepare(`DELETE FROM users WHERE id = 'u2'`).run();
    const u2Count = legacy.prepare(`SELECT COUNT(*) as c FROM in_app_notifications WHERE user_id = 'u2'`).get() as { c: number };
    expect(u2Count.c).toBe(0);

    // Restore clean test DB handle for subsequent tests
    setTestDatabase(null);
    legacy.close();
  });
});
