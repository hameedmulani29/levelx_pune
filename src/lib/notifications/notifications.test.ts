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
import { getDb, schema, setTestDatabase } from "../db";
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
