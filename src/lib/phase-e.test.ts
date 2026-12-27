import Database from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let mockedUser: { id: string; email: string; name: string | null; phone: string | null } | null = null;
vi.mock("./auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./auth")>();
  return {
    ...actual,
    currentUser: async () => mockedUser,
  };
});

let failResolveLocation = false;
vi.mock("./catalog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./catalog")>();
  return {
    ...actual,
    resolveLocation: async (lat: number, lng: number) => {
      if (failResolveLocation) throw new Error("INTERNAL_DB_SECRET_PATH_LEAK");
      return actual.resolveLocation(lat, lng);
    },
  };
});

import { PATCH as patchAccountRoute } from "@/app/api/account/route";
import { POST as postLocationRoute } from "@/app/api/location/route";
import { POST as cancelOrderRoute } from "@/app/api/orders/[id]/route";
import { createUserRecord } from "./auth";
import { keywordSearch, resolveLocation } from "./catalog";
import { getDb, schema, setTestDatabase } from "./db";
import { seedCatalogue } from "./db/seed-core";
import { cancelOrder, createPaymentSession, getOrder, payAndPlaceOrder } from "./orders";
import { resetRateLimiter } from "./rate-limit";

let sqlite: Database.Database;
let storeId: number;

beforeEach(async () => {
  sqlite = new Database(":memory:");
  setTestDatabase(sqlite);
  seedCatalogue(sqlite, { resetCatalogue: false });
  resetRateLimiter();
  mockedUser = null;
  failResolveLocation = false;
  const loc = await resolveLocation(17.4401, 78.3489);
  storeId = loc.store!.id;
});

function createUserWithAddress(email: string) {
  const user = createUserRecord({ email, password: "Password123!", name: "Phase E QA" });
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

describe("Phase E4 — Targeted Backend Fixes (DEF-2, DEF-3, DEF-4, DEF-5, DEF-7)", () => {
  it("DEF-3: advances simulated order stages atomically with no duplicate order_events under concurrent reads", async () => {
    const { user, address } = createUserWithAddress("def3@example.com");
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    const session = await createPaymentSession(user.id, address.id, [{ variantId: milk.variantId, qty: 1 }], {});
    const { orderId } = await payAndPlaceOrder(user.id, session.sessionId, "UPI");

    // Backdate order so simulation advances all the way to delivered
    const oldPlaced = new Date(Date.now() - 10 * 60_000).toISOString();
    sqlite.prepare(`UPDATE orders SET placed_at = ? WHERE id = ?`).run(oldPlaced, orderId);

    const results = await Promise.all([
      getOrder(user.id, orderId),
      getOrder(user.id, orderId),
      getOrder(user.id, orderId),
    ]);

    for (const r of results) {
      expect(r?.status).toBe("delivered");
    }

    const events = sqlite
      .prepare(`SELECT status, COUNT(*) as c FROM order_events WHERE order_id = ? GROUP BY status`)
      .all(orderId) as { status: string; c: number }[];
    expect(events.length).toBeGreaterThanOrEqual(2);
    for (const ev of events) {
      expect(ev.c).toBe(1);
    }
  });

  it("DEF-4: /api/location returns sanitized 500 error without leaking internal message", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    failResolveLocation = true;

    const res = await postLocationRoute(
      new Request("http://localhost:3000/api/location", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lat: 17.44, lng: 78.34, label: "Gachibowli" }),
      }),
    );

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Could not resolve delivery location. Please try again.");
    expect(JSON.stringify(body)).not.toContain("INTERNAL_DB_SECRET_PATH_LEAK");
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("DEF-5: PATCH /api/account handles empty body cleanly and returns unchanged profile", async () => {
    const { user } = createUserWithAddress("def5@example.com");
    mockedUser = { id: user.id, email: user.email, name: user.name, phone: user.phone };

    const res = await patchAccountRoute(
      new Request("http://localhost:3000/api/account", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.profile.email).toBe("def5@example.com");
    expect(body.profile.name).toBe("Phase E QA");
  });

  it("DEF-7: createUserRecord is atomic and leaves no orphaned user when preferences insert fails", () => {
    // Inject a trigger that forces user_preferences INSERT to fail
    sqlite.exec(`
      CREATE TRIGGER fail_prefs_insert BEFORE INSERT ON user_preferences
      BEGIN
        SELECT RAISE(ABORT, 'simulated_prefs_failure');
      END;
    `);

    expect(() =>
      createUserRecord({ email: "atomic@example.com", password: "Password123!", name: "Atomic" }),
    ).toThrow(/simulated_prefs_failure/);

    const userRow = sqlite.prepare(`SELECT COUNT(*) as c FROM users WHERE email = 'atomic@example.com'`).get() as {
      c: number;
    };
    expect(userRow.c).toBe(0);
  });

  it("DEF-2: repeat cancelOrder preserves idempotency (200 alreadyCancelled) and restores stock exactly once", async () => {
    const { user, address } = createUserWithAddress("def2@example.com");
    mockedUser = { id: user.id, email: user.email, name: user.name, phone: user.phone };
    const milk = (await keywordSearch(storeId, "milk")).cards[0];

    const stockBefore = (
      sqlite.prepare(`SELECT stock FROM inventory WHERE store_id = ? AND variant_id = ?`).get(storeId, milk.variantId) as {
        stock: number;
      }
    ).stock;

    const session = await createPaymentSession(user.id, address.id, [{ variantId: milk.variantId, qty: 2 }], {});
    const { orderId } = await payAndPlaceOrder(user.id, session.sessionId, "UPI");

    const stockAfterOrder = (
      sqlite.prepare(`SELECT stock FROM inventory WHERE store_id = ? AND variant_id = ?`).get(storeId, milk.variantId) as {
        stock: number;
      }
    ).stock;
    expect(stockAfterOrder).toBe(stockBefore - 2);

    const first = await cancelOrder(user.id, orderId);
    expect(first).toEqual({ ok: true });

    const secondRes = await cancelOrderRoute(
      new Request(`http://localhost:3000/api/orders/${orderId}`, { method: "POST" }),
      { params: Promise.resolve({ id: String(orderId) }) },
    );
    expect(secondRes.status).toBe(200);
    expect(await secondRes.json()).toEqual({ ok: true, alreadyCancelled: true });

    const stockAfterRepeatCancel = (
      sqlite.prepare(`SELECT stock FROM inventory WHERE store_id = ? AND variant_id = ?`).get(storeId, milk.variantId) as {
        stock: number;
      }
    ).stock;
    expect(stockAfterRepeatCancel).toBe(stockBefore);
  });
});
