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

import { GET as getReplenishmentRoute } from "@/app/api/replenishment/route";
import { runShoppingAgent } from "../ai/shopping-agent";
import { createUserRecord } from "../auth";
import { keywordSearch, resolveLocation } from "../catalog";
import { getDb, schema, setTestDatabase } from "../db";
import { seedCatalogue } from "../db/seed-core";
import { resetRateLimiter } from "../rate-limit";
import { recordPurchasesAndUpdateRestock, updateRestockReminder } from "../replenishment";
import { getSmartRestockPredictions } from "./index";
import { computeRestockPredictions, type CompletedPurchaseRecord } from "./predictor";

let sqlite: Database.Database;
let storeId: number;

function daysAgo(days: number, from = new Date(2026, 5, 20, 12, 0)): string {
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() - days, 10, 0).toISOString();
}

function makePurchase(overrides: Partial<CompletedPurchaseRecord>): CompletedPurchaseRecord {
  return {
    orderId: 1,
    orderStatus: "delivered",
    productId: 10,
    variantId: 101,
    name: "Rolled Oats",
    unitLabel: "500 g",
    emoji: "🥣",
    qty: 1,
    unitPrice: 120,
    completedAt: daysAgo(10),
    ...overrides,
  };
}

function insertDeliveredOrder(params: {
  userId: string;
  status: string;
  placedAt: string;
  deliveredAt?: string | null;
  item: { productId: number; variantId: number; name: string; unit: string; emoji: string; qty: number; unitPrice: number };
}) {
  const info = sqlite
    .prepare(
      `INSERT INTO orders (user_id, store_id, address_snapshot, bill, payment_mode, status, eta_minutes, placed_at, delivered_at)
       VALUES (?, ?, '{}', ?, 'UPI', ?, 10, ?, ?)`,
    )
    .run(
      params.userId,
      storeId,
      JSON.stringify({ grandTotal: params.item.unitPrice * params.item.qty }),
      params.status,
      params.placedAt,
      params.deliveredAt ?? (params.status === "delivered" ? params.placedAt : null),
    );
  const orderId = Number(info.lastInsertRowid);
  recordPurchasesAndUpdateRestock(params.userId, orderId, [params.item], params.placedAt);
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

describe("Phase C3.2 — Pure Deterministic Prediction Engine", () => {
  const now = new Date(2026, 5, 20, 12, 0);

  it("handles 0 and 1 completed purchases honestly as learning (no fabricated date)", () => {
    expect(computeRestockPredictions({ purchases: [], now })).toHaveLength(0);

    const one = computeRestockPredictions({
      purchases: [makePurchase({ orderId: 1, completedAt: daysAgo(5, now) })],
      now,
    });
    expect(one).toHaveLength(1);
    expect(one[0].status).toBe("learning");
    expect(one[0].confidence).toBe("low");
    expect(one[0].estimateSource).toBe("insufficient_history");
    expect(one[0].estimatedNextRestockAt).toBeNull();
    expect(one[0].typicalIntervalDays).toBeNull();
  });

  it("uses robust median interval and assigns low / medium / high confidence accurately", () => {
    // 2 completed purchases -> 1 interval -> low confidence
    const two = computeRestockPredictions({
      purchases: [
        makePurchase({ orderId: 1, completedAt: daysAgo(20, now) }),
        makePurchase({ orderId: 2, completedAt: daysAgo(10, now) }),
      ],
      now,
    });
    expect(two[0].typicalIntervalDays).toBe(10);
    expect(two[0].observedIntervalCount).toBe(1);
    expect(two[0].confidence).toBe("low");
    expect(two[0].status).toBe("due_soon"); // 0 days remaining (<= 3d threshold)
    expect(two[0].daysUntilRestock).toBe(0);

    // 3 completed purchases with consistent intervals -> medium confidence
    const three = computeRestockPredictions({
      purchases: [
        makePurchase({ orderId: 1, completedAt: daysAgo(40, now) }),
        makePurchase({ orderId: 2, completedAt: daysAgo(25, now) }),
        makePurchase({ orderId: 3, completedAt: daysAgo(10, now) }),
      ],
      now,
    });
    expect(three[0].typicalIntervalDays).toBe(15);
    expect(three[0].confidence).toBe("medium");
    expect(three[0].status).toBe("upcoming");

    // 4 completed purchases with outlier gap (intervals: 10, 10, 45) -> median is 10, NOT 21.7!
    const skewed = computeRestockPredictions({
      purchases: [
        makePurchase({ orderId: 1, completedAt: daysAgo(70, now) }),
        makePurchase({ orderId: 2, completedAt: daysAgo(25, now) }),
        makePurchase({ orderId: 3, completedAt: daysAgo(15, now) }),
        makePurchase({ orderId: 4, completedAt: daysAgo(5, now) }),
      ],
      now,
    });
    expect(skewed[0].typicalIntervalDays).toBe(10);
    expect(skewed[0].observedIntervalCount).toBe(3);
    expect(skewed[0].confidence).toBe("high");
  });

  it("lowers confidence when purchase quantities vary significantly", () => {
    const varied = computeRestockPredictions({
      purchases: [
        makePurchase({ orderId: 1, qty: 1, completedAt: daysAgo(40, now) }),
        makePurchase({ orderId: 2, qty: 4, completedAt: daysAgo(30, now) }),
        makePurchase({ orderId: 3, qty: 1, completedAt: daysAgo(20, now) }),
        makePurchase({ orderId: 4, qty: 1, completedAt: daysAgo(10, now) }),
      ],
      now,
    });
    expect(varied[0].quantityInconsistent).toBe(true);
    expect(varied[0].confidence).not.toBe("high");
  });

  it("separates different variants / pack sizes instead of mixing them", () => {
    const res = computeRestockPredictions({
      purchases: [
        makePurchase({ orderId: 1, variantId: 101, unitLabel: "500 g", completedAt: daysAgo(20, now) }),
        makePurchase({ orderId: 2, variantId: 102, unitLabel: "1 kg", completedAt: daysAgo(10, now) }),
      ],
      now,
    });
    expect(res).toHaveLength(2);
    expect(res.every((r) => r.status === "learning")).toBe(true);
  });

  it("excludes cancelled, in-progress, invalid, and future-dated records", () => {
    const res = computeRestockPredictions({
      purchases: [
        makePurchase({ orderId: 1, orderStatus: "cancelled", completedAt: daysAgo(30, now) }),
        makePurchase({ orderId: 2, orderStatus: "placed", completedAt: daysAgo(20, now) }),
        makePurchase({ orderId: 3, orderStatus: "delivered", completedAt: "not-a-date" }),
        makePurchase({ orderId: 4, orderStatus: "delivered", completedAt: daysAgo(-15, now) }), // future
      ],
      now,
    });
    expect(res).toHaveLength(0);
  });

  it("computes overdue, due_soon, and unavailable statuses accurately", () => {
    const live = new Map([[101, { available: true, currentPrice: 120, currentMrp: 150, stock: 5 }]]);
    const overdue = computeRestockPredictions({
      purchases: [
        makePurchase({ orderId: 1, completedAt: daysAgo(25, now) }),
        makePurchase({ orderId: 2, completedAt: daysAgo(15, now) }),
      ],
      liveByVariant: live,
      hasStoreSelected: true,
      now,
    });
    expect(overdue[0].status).toBe("overdue");
    expect(overdue[0].daysUntilRestock).toBe(-5);

    const oos = computeRestockPredictions({
      purchases: [
        makePurchase({ orderId: 1, completedAt: daysAgo(25, now) }),
        makePurchase({ orderId: 2, completedAt: daysAgo(15, now) }),
      ],
      liveByVariant: new Map([[101, { available: false, currentPrice: 120, currentMrp: 150, stock: 0 }]]),
      hasStoreSelected: true,
      now,
    });
    expect(oos[0].status).toBe("unavailable");
    expect(oos[0].available).toBe(false);
  });
});

describe("Phase C3.2 — SQLite Integration, Overrides, API Security & AI", () => {
  it("revalidates live prices, preserves manual overrides, isolates users, and answers AI restock questions", async () => {
    const alice = createUserRecord({ email: "alice-rs@example.com", password: "Password123!" });
    const bob = createUserRecord({ email: "bob-rs@example.com", password: "Password123!" });
    const milk = (await keywordSearch(storeId, "milk")).cards[0];

    const now = new Date();
    const d1 = daysAgo(21, now);
    const d2 = daysAgo(14, now);
    const d3 = daysAgo(7, now);

    // 3 delivered orders (7-day interval) + 1 in-progress order (must be excluded from prediction)
    insertDeliveredOrder({
      userId: alice.id,
      status: "delivered",
      placedAt: d1,
      item: { productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 1, unitPrice: milk.price },
    });
    insertDeliveredOrder({
      userId: alice.id,
      status: "delivered",
      placedAt: d2,
      item: { productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 1, unitPrice: milk.price },
    });
    insertDeliveredOrder({
      userId: alice.id,
      status: "delivered",
      placedAt: d3,
      item: { productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 1, unitPrice: milk.price },
    });
    insertDeliveredOrder({
      userId: alice.id,
      status: "placed",
      placedAt: now.toISOString(),
      item: { productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 1, unitPrice: milk.price },
    });

    // Change live price to ensure predictions return live price, NOT historical price
    const livePrice = milk.price + 11;
    sqlite.prepare(`UPDATE inventory SET price = ? WHERE store_id = ? AND variant_id = ?`).run(livePrice, storeId, milk.variantId);

    const preds = getSmartRestockPredictions(alice.id, { storeId, now });
    expect(preds).toHaveLength(1);
    expect(preds[0].completedPurchaseCount).toBe(3);
    expect(preds[0].typicalIntervalDays).toBe(7);
    expect(preds[0].confidence).toBe("medium");
    expect(preds[0].currentPrice).toBe(livePrice);

    // Apply manual override -> preserved separately from typicalIntervalDays
    const rem = getDb().select().from(schema.restockItems).all().find((r) => r.userId === alice.id)!;
    updateRestockReminder(alice.id, rem.id, { overrideDays: 12 });
    const withOverride = getSmartRestockPredictions(alice.id, { storeId, now });
    expect(withOverride[0].confidence).toBe("manual");
    expect(withOverride[0].userOverrideDays).toBe(12);
    expect(withOverride[0].typicalIntervalDays).toBe(7);

    // API Auth & user isolation
    mockedUser = null;
    expect((await getReplenishmentRoute(new Request("http://localhost:3000/api/replenishment"))).status).toBe(401);

    mockedUser = { id: bob.id, email: bob.email, name: bob.name };
    const bobRes = await getReplenishmentRoute(new Request("http://localhost:3000/api/replenishment"));
    expect(bobRes.status).toBe(200);
    const bobBody = await bobRes.json();
    expect(bobBody.predictions).toHaveLength(0);

    // Deterministic AI assistant restock Q&A
    const aiRes = await runShoppingAgent(
      [{ role: "user", content: "Which products may I need to buy soon?" }],
      { storeId, locationLabel: "Gachibowli", userId: alice.id, cart: [] },
    );
    expect(aiRes.toolsUsed).toContain("Checked restock predictions");
    expect(aiRes.reply.toLowerCase()).toContain(milk.name.toLowerCase().split(" ")[0]);
  });
});
