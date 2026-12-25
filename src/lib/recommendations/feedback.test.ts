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

import { GET as getAltsRoute } from "@/app/api/recommendations/alternatives/route";
import {
  DELETE as deleteFeedbackRoute,
  GET as getFeedbackRoute,
  POST as postFeedbackRoute,
} from "@/app/api/recommendations/feedback/route";
import { createUserRecord } from "../auth";
import { keywordSearch, resolveLocation } from "../catalog";
import { setTestDatabase } from "../db";
import { seedCatalogue } from "../db/seed-core";
import { saveUserGoalsAndPreferences } from "../goals";
import { resetRateLimiter } from "../rate-limit";
import { validateRequestOrigin } from "../security";
import { RECOMMENDATION_WEIGHTS } from "./config";
import { findAlternativesForProduct, getActiveFeedbackMap, listUserFeedback, undoFeedback, upsertFeedback } from "./feedback";
import { getPersonalizedRecommendations } from "./index";

let sqlite: Database.Database;
let storeId: number;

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

describe("Phase C3.4 — Feedback Persistence & Undo", () => {
  it("creates, updates without duplicate active rows, and undoes feedback while preserving history", async () => {
    const u = createUserRecord({ email: "fb@example.com", password: "Password123!" });
    const milk = (await keywordSearch(storeId, "milk")).cards[0];

    const first = upsertFeedback(u.id, {
      productId: milk.productId,
      variantId: milk.variantId,
      feedbackType: "not_interested",
      reason: "Prefer another brand",
    });
    expect(first.active).toBe(true);
    expect(listUserFeedback(u.id)).toHaveLength(1);

    // Updating deactivates old row and inserts new active row (no duplicate active rows)
    const second = upsertFeedback(u.id, {
      productId: milk.productId,
      variantId: milk.variantId,
      feedbackType: "too_expensive",
    });
    expect(second.feedbackType).toBe("too_expensive");
    expect(listUserFeedback(u.id)).toHaveLength(1);

    const totalRows = (sqlite.prepare(`SELECT COUNT(*) as c FROM recommendation_feedback WHERE user_id = ?`).get(u.id) as { c: number }).c;
    expect(totalRows).toBe(2); // history preserved

    // Undo sets active = 0
    expect(undoFeedback(u.id, milk.productId)).toBe(true);
    expect(listUserFeedback(u.id)).toHaveLength(0);
    expect(undoFeedback(u.id, milk.productId)).toBe(false);
  });

  it("rejects non-existent products and mismatched variants", async () => {
    const u = createUserRecord({ email: "bad@example.com", password: "Password123!" });
    expect(() => upsertFeedback(u.id, { productId: 999999, feedbackType: "irrelevant" })).toThrow("product_not_found");

    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    const paneer = (await keywordSearch(storeId, "paneer")).cards[0];
    expect(() =>
      upsertFeedback(u.id, { productId: milk.productId, variantId: paneer.variantId, feedbackType: "irrelevant" }),
    ).toThrow("invalid_variant");
  });
});

describe("Phase C3.4 — Recommendation Adjustment & Alternatives", () => {
  it("preserves exact C1 weights and responds to hard-exclude, soft-penalty, and undo feedback", () => {
    expect(RECOMMENDATION_WEIGHTS).toEqual({
      goal: 0.3,
      category: 0.22,
      budget: 0.2,
      purchaseHistory: 0.18,
      discount: 0.1,
    });

    const u = createUserRecord({ email: "rank@example.com", password: "Password123!" });
    saveUserGoalsAndPreferences(u.id, {
      goals: [{ goalId: "build_muscle" }],
      preferences: { preferredCategories: ["Dairy, Bread & Eggs"], onboardingCompleted: true },
    });

    const before = getPersonalizedRecommendations(storeId, u.id, { limit: 10 });
    expect(before.length).toBeGreaterThan(2);
    const target = before[0].card;
    const baseScore = before[0].score;

    // Hard exclude (`not_interested`) removes product completely
    upsertFeedback(u.id, { productId: target.productId, feedbackType: "not_interested" });
    const afterExclude = getPersonalizedRecommendations(storeId, u.id, { limit: 40 });
    expect(afterExclude.some((r) => r.card.productId === target.productId)).toBe(false);

    // Switch to soft penalty (`too_expensive`) -> lowers score rather than hiding forever
    upsertFeedback(u.id, { productId: target.productId, feedbackType: "too_expensive" });
    const afterPenalty = getPersonalizedRecommendations(storeId, u.id, { limit: 200 }).find((r) => r.card.productId === target.productId);
    expect(afterPenalty).toBeDefined();
    expect(afterPenalty!.score).toBeLessThan(baseScore);

    // Undo restores original score deterministically
    undoFeedback(u.id, target.productId);
    const afterUndo = getPersonalizedRecommendations(storeId, u.id, { limit: 10 });
    expect(afterUndo[0].card.productId).toBe(target.productId);
    expect(afterUndo[0].score).toBe(baseScore);
  });

  it("returns real in-stock alternatives excluding rejected products", async () => {
    const u = createUserRecord({ email: "alt@example.com", password: "Password123!" });
    const milk = (await keywordSearch(storeId, "milk")).cards[0];

    const res = findAlternativesForProduct(storeId, u.id, milk.productId, { limit: 5, preferCheaper: true });
    expect(res).not.toBeNull();
    expect(res!.alternatives.length).toBeGreaterThan(0);
    expect(res!.alternatives.every((a) => a.card.productId !== milk.productId && a.card.stock > 0 && a.card.price > 0)).toBe(true);

    // Exclude the first alternative via feedback -> it must no longer appear in alternatives
    const firstAlt = res!.alternatives[0].card;
    upsertFeedback(u.id, { productId: firstAlt.productId, feedbackType: "irrelevant" });
    const res2 = findAlternativesForProduct(storeId, u.id, milk.productId, { limit: 5, preferCheaper: true });
    expect(res2!.alternatives.some((a) => a.card.productId === firstAlt.productId)).toBe(false);
  });
});

describe("Phase C3.4 — API Security & Cross-User Isolation", () => {
  it("enforces auth, isolates feedback across users, validates payloads, and preserves Origin checks", async () => {
    mockedUser = null;
    expect((await getFeedbackRoute()).status).toBe(401);

    const alice = createUserRecord({ email: "alice-fb@example.com", password: "Password123!" });
    const bob = createUserRecord({ email: "bob-fb@example.com", password: "Password123!" });
    const milk = (await keywordSearch(storeId, "milk")).cards[0];

    mockedUser = { id: alice.id, email: alice.email, name: alice.name };
    const postRes = await postFeedbackRoute(
      new Request("http://localhost:3000/api/recommendations/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: milk.productId, feedbackType: "not_interested" }),
      }),
    );
    expect(postRes.status).toBe(201);

    // Bob's recommendations and feedback list are completely unaffected by Alice's feedback
    expect(getActiveFeedbackMap(bob.id).size).toBe(0);
    mockedUser = { id: bob.id, email: bob.email, name: bob.name };
    const bobList = await (await getFeedbackRoute()).json();
    expect(bobList.feedback).toHaveLength(0);

    // Bob cannot undo Alice's feedback
    const bobDel = await deleteFeedbackRoute(
      new Request(`http://localhost:3000/api/recommendations/feedback?productId=${milk.productId}`, { method: "DELETE" }),
    );
    expect(bobDel.status).toBe(404);

    // Invalid feedback type rejected
    const badRes = await postFeedbackRoute(
      new Request("http://localhost:3000/api/recommendations/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: milk.productId, feedbackType: "arbitrary_hack" }),
      }),
    );
    expect(badRes.status).toBe(400);

    // Alternatives API works
    const altRes = await getAltsRoute(
      new Request(`http://localhost:3000/api/recommendations/alternatives?productId=${milk.productId}&limit=3`),
    );
    expect(altRes.status).toBe(200);

    // Origin protection preserved
    expect(
      validateRequestOrigin(
        new Request("http://localhost:3000/api/recommendations/feedback", {
          method: "POST",
          headers: { Origin: "https://evil.example.com" },
        }),
      ).allowed,
    ).toBe(false);
  });
});
