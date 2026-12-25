import Database from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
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

import { DELETE as deleteFeedbackRoute, GET as getFeedbackRoute } from "@/app/api/recommendations/feedback/route";
import { createUserRecord } from "../auth";
import { keywordSearch, resolveLocation } from "../catalog";
import { setTestDatabase } from "../db";
import { seedCatalogue } from "../db/seed-core";
import { resetRateLimiter } from "../rate-limit";
import { listUserFeedback, restoreAllFeedback, upsertFeedback } from "./feedback";
import { getPersonalizedRecommendations } from "./index";

let sqlite: Database.Database;
let storeId: number;

beforeEach(async () => {
  sqlite = new Database(":memory:");
  setTestDatabase(sqlite);
  seedCatalogue(sqlite, { resetCatalogue: false });
  resetRateLimiter();
  mockedUser = null;
  const loc = await resolveLocation(17.4401, 78.3489);
  storeId = loc.store!.id;
});

describe("Phase D2 — Hidden Recommendations Management", () => {
  it("lists enriched active feedback distinguishing hard exclusions from soft penalties", async () => {
    const u = createUserRecord({ email: "d2@example.com", password: "Password123!" });
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    const paneer = (await keywordSearch(storeId, "paneer")).cards[0];

    upsertFeedback(u.id, { productId: milk.productId, variantId: milk.variantId, feedbackType: "not_interested", reason: "Not for me" });
    upsertFeedback(u.id, { productId: paneer.productId, variantId: paneer.variantId, feedbackType: "too_expensive" });

    const list = listUserFeedback(u.id);
    expect(list).toHaveLength(2);

    const milkEntry = list.find((x) => x.productId === milk.productId)!;
    expect(milkEntry.productName).toBe(milk.name);
    expect(milkEntry.brand).toBe(milk.brand);
    expect(milkEntry.unit).toBe(milk.unit);
    expect(milkEntry.effect).toBe("excluded");
    expect(milkEntry.productExists).toBe(true);

    const paneerEntry = list.find((x) => x.productId === paneer.productId)!;
    expect(paneerEntry.effect).toBe("deprioritized");
  });

  it("supports individual restore, duplicate restore (404), and bulk restore-all while isolating users and preserving history", async () => {
    const alice = createUserRecord({ email: "alice-d2@example.com", password: "Password123!" });
    const bob = createUserRecord({ email: "bob-d2@example.com", password: "Password123!" });
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    const paneer = (await keywordSearch(storeId, "paneer")).cards[0];

    upsertFeedback(alice.id, { productId: milk.productId, feedbackType: "not_interested" });
    upsertFeedback(alice.id, { productId: paneer.productId, feedbackType: "irrelevant" });
    upsertFeedback(bob.id, { productId: milk.productId, feedbackType: "not_interested" });

    // Milk is excluded from Alice's recommendations
    expect(getPersonalizedRecommendations(storeId, alice.id, { limit: 200 }).some((r) => r.card.productId === milk.productId)).toBe(false);

    // Individual restore via DELETE API
    mockedUser = { id: alice.id, email: alice.email, name: alice.name };
    const r1 = await deleteFeedbackRoute(
      new Request(`http://localhost:3000/api/recommendations/feedback?productId=${milk.productId}`, { method: "DELETE" }),
    );
    expect(r1.status).toBe(200);

    // Duplicate restore returns 404
    const rDup = await deleteFeedbackRoute(
      new Request(`http://localhost:3000/api/recommendations/feedback?productId=${milk.productId}`, { method: "DELETE" }),
    );
    expect(rDup.status).toBe(404);

    // Milk is immediately eligible again for Alice
    expect(getPersonalizedRecommendations(storeId, alice.id, { limit: 200 }).some((r) => r.card.productId === milk.productId)).toBe(true);

    // Restore-all clears Alice's remaining active entries WITHOUT affecting Bob
    const rAll = await deleteFeedbackRoute(new Request("http://localhost:3000/api/recommendations/feedback?all=1", { method: "DELETE" }));
    expect(rAll.status).toBe(200);
    expect((await rAll.json()).restoredCount).toBe(1);

    // Alice's GET returns empty list; Bob still has 1 active entry
    expect((await (await getFeedbackRoute()).json()).feedback).toHaveLength(0);
    expect(listUserFeedback(bob.id)).toHaveLength(1);

    // History rows preserved (active = 0)
    const aliceTotalRows = (sqlite.prepare(`SELECT COUNT(*) as c FROM recommendation_feedback WHERE user_id = ?`).get(alice.id) as { c: number }).c;
    expect(aliceTotalRows).toBe(2);

    // Re-calling restoreAllFeedback when empty is safe (returns 0)
    expect(restoreAllFeedback(alice.id)).toBe(0);
  });
});
