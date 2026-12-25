import Database from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { LOCATION_COOKIE } from "../config";

let mockedCookieValue: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === LOCATION_COOKIE && mockedCookieValue ? { value: mockedCookieValue } : undefined),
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

import { GET as getRecommendationsRoute } from "@/app/api/recommendations/route";
import { createUserRecord } from "../auth";
import { saveBudget } from "../budget";
import { keywordSearch, resolveLocation } from "../catalog";
import { getDb, schema, setTestDatabase } from "../db";
import { seedCatalogue } from "../db/seed-core";
import { getRecentlyPurchasedCards, saveUserGoalsAndPreferences } from "../goals";
import { cancelOrder, createPaymentSession, payAndPlaceOrder } from "../orders";
import { resetRateLimiter } from "../rate-limit";
import { buildRecommendationSections, getPersonalizedRecommendations, getUserPurchaseSignals } from "./index";
import { scoreAndRankProducts, type CandidateProduct, type RecommendationSignals } from "./scoring";

let sqlite: Database.Database;
let storeId: number;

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

async function placeOrder(userId: string, addressId: number, variantId: number, qty = 1) {
  const session = await createPaymentSession(userId, addressId, [{ variantId, qty }], {});
  return payAndPlaceOrder(userId, session.sessionId, "UPI");
}

function setStock(variantId: number, stock: number) {
  sqlite.prepare(`UPDATE inventory SET stock = ? WHERE store_id = ? AND variant_id = ?`).run(stock, storeId, variantId);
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
});

describe("Phase C1 — Personalized Recommendation Engine", () => {
  it("1. ranks goal-relevant products higher based on selected onboarding goals", () => {
    const u = createUserRecord({ email: "muscle@example.com", password: "Password123!" });
    saveUserGoalsAndPreferences(u.id, {
      goals: [{ goalId: "build_muscle" }],
      preferences: { diet: "none", onboardingCompleted: true },
    });

    const recs = getPersonalizedRecommendations(storeId, u.id, { limit: 10 });
    expect(recs.length).toBe(10);
    expect(recs[0].breakdown.goal).toBeGreaterThan(0);
    expect(recs[0].reasons).toContain("goal_match");
    expect(recs[0].explanation.toLowerCase()).toContain("build muscle");
  });

  it("2. honors preferredCategories (including exact catalog names and legacy aliases)", () => {
    const u = createUserRecord({ email: "dairy@example.com", password: "Password123!" });
    saveUserGoalsAndPreferences(u.id, {
      goals: [],
      preferences: {
        preferredCategories: ["Personal Care", "Breakfast & Instant Food"], // exact + legacy alias
        onboardingCompleted: true,
      },
    });

    const recs = getPersonalizedRecommendations(storeId, u.id, { limit: 10 });
    const prefMatches = recs.filter((r) => r.reasons.includes("preferred_category"));
    expect(prefMatches.length).toBeGreaterThanOrEqual(3);
    expect(
      prefMatches.some((r) =>
        ["Personal Care", "Tea, Coffee & Breakfast", "Instant & Frozen Food"].includes(r.topCategoryName),
      ),
    ).toBe(true);
    expect(prefMatches[0].explanation.toLowerCase()).toContain("preferred");
  });

  it("3. prioritizes budget-compatible items and handles exhausted budgets honestly", () => {
    const u = createUserRecord({ email: "budget@example.com", password: "Password123!" });
    saveBudget(u.id, { period: "weekly", amount: 500 });

    const payload = buildRecommendationSections(storeId, u.id);
    expect(payload.hasBudget).toBe(true);
    const budgetSection = payload.sections.find((s) => s.id === "within_budget");
    expect(budgetSection).toBeDefined();
    expect(budgetSection!.items.every((i) => i.card.price <= payload.budgetContext.hardCeiling)).toBe(true);

    // Exhaust the budget by inserting a non-cancelled order over budget
    const now = new Date().toISOString();
    sqlite
      .prepare(
        `INSERT INTO orders (user_id, store_id, address_snapshot, bill, payment_mode, status, eta_minutes, placed_at)
         VALUES (?, ?, '{}', ?, 'UPI', 'delivered', 10, ?)`,
      )
      .run(u.id, storeId, JSON.stringify({ grandTotal: 900 }), now);

    const exhaustedPayload = buildRecommendationSections(storeId, u.id);
    expect(exhaustedPayload.budgetContext.isExhausted).toBe(true);
    const exhaustedBudgetSec = exhaustedPayload.sections.find((s) => s.id === "within_budget");
    if (exhaustedBudgetSec) {
      expect(exhaustedBudgetSec.subtitle.toLowerCase()).toContain("exceeded");
      expect(exhaustedBudgetSec.items.every((i) => i.card.price <= 80)).toBe(true);
    }
  });

  it("4. uses valid purchase history to boost repeat products and populate 'You may want again'", async () => {
    const { user, address } = createUserWithAddress("repeat@example.com");
    const paneer = (await keywordSearch(storeId, "paneer")).cards[0];
    setStock(paneer.variantId, 10);

    await placeOrder(user.id, address.id, paneer.variantId, 2);

    const signals = getUserPurchaseSignals(user.id);
    expect(signals.totalValidPurchases).toBe(1);
    expect(signals.productCounts.get(paneer.productId)).toBe(1);

    const payload = buildRecommendationSections(storeId, user.id);
    expect(payload.hasPurchaseHistory).toBe(true);
    const repeatSec = payload.sections.find((s) => s.id === "you_may_want_again");
    expect(repeatSec).toBeDefined();
    expect(repeatSec!.items.some((i) => i.card.productId === paneer.productId)).toBe(true);
  });

  it("5. excludes cancelled orders from purchase history signals, recommendations, and recent cards", async () => {
    const { user, address } = createUserWithAddress("cancelrec@example.com");
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    setStock(milk.variantId, 10);

    const { orderId } = await placeOrder(user.id, address.id, milk.variantId, 1);
    expect(getUserPurchaseSignals(user.id).totalValidPurchases).toBe(1);
    expect(getRecentlyPurchasedCards(user.id, storeId)).toHaveLength(1);

    const cancelRes = await cancelOrder(user.id, orderId);
    expect(cancelRes).toEqual({ ok: true });

    expect(getUserPurchaseSignals(user.id).totalValidPurchases).toBe(0);
    expect(getRecentlyPurchasedCards(user.id, storeId)).toHaveLength(0);

    const payload = buildRecommendationSections(storeId, user.id);
    expect(payload.hasPurchaseHistory).toBe(false);
    expect(payload.sections.find((s) => s.id === "you_may_want_again")).toBeUndefined();
  });

  it("6. strictly excludes unavailable (out-of-stock) products from all recommendations", async () => {
    const { user, address } = createUserWithAddress("oos@example.com");
    const curd = (await keywordSearch(storeId, "curd")).cards[0];
    setStock(curd.variantId, 5);

    await placeOrder(user.id, address.id, curd.variantId, 1);
    // Mark all variants of that product out of stock
    sqlite
      .prepare(
        `UPDATE inventory SET stock = 0
         WHERE store_id = ? AND variant_id IN (SELECT id FROM variants WHERE product_id = ?)`,
      )
      .run(storeId, curd.productId);

    const recs = getPersonalizedRecommendations(storeId, user.id, { limit: 40 });
    expect(recs.every((r) => r.card.stock > 0)).toBe(true);
    expect(recs.some((r) => r.card.productId === curd.productId)).toBe(false);
    expect(getRecentlyPurchasedCards(user.id, storeId)).toHaveLength(0);
  });

  it("7. returns 409 needs_location when delivery location cookie is missing", async () => {
    mockedCookieValue = undefined;
    const res = await getRecommendationsRoute(new Request("http://localhost:3000/api/recommendations"));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("needs_location");
  });

  it("8. handles empty user preferences cleanly with non-empty discovery fallback", () => {
    const u = createUserRecord({ email: "empty@example.com", password: "Password123!" });
    const payload = buildRecommendationSections(storeId, u.id);
    expect(payload.personalized).toBe(false);
    expect(payload.sections.length).toBeGreaterThan(0);
    expect(payload.sections[0].id).toBe("recommended_for_you");
    expect(payload.sections[0].items.length).toBeGreaterThan(0);
    expect(payload.sections[0].items.every((i) => i.card.stock > 0 && i.card.price > 0)).toBe(true);
  });

  it("9. provides useful onboarding-driven fallback for new users with zero purchase history", () => {
    const u = createUserRecord({ email: "newbie@example.com", password: "Password123!" });
    saveUserGoalsAndPreferences(u.id, {
      goals: [{ goalId: "eat_healthier" }],
      preferences: {
        diet: "veg",
        preferredCategories: ["Fruits & Vegetables"],
        onboardingCompleted: true,
      },
    });
    saveBudget(u.id, { period: "monthly", amount: 2000 });

    const payload = buildRecommendationSections(storeId, u.id);
    expect(payload.personalized).toBe(true);
    expect(payload.hasPurchaseHistory).toBe(false);
    expect(payload.sections.some((s) => s.id === "recommended_for_you")).toBe(true);
    expect(payload.sections.some((s) => s.id === "within_budget")).toBe(true);
    expect(payload.sections.every((s) => s.items.every((i) => i.card.stock > 0))).toBe(true);
  });

  it("10. enforces category diversity and avoids duplicating products across homepage sections", () => {
    const u = createUserRecord({ email: "diverse@example.com", password: "Password123!" });
    saveUserGoalsAndPreferences(u.id, {
      goals: [{ goalId: "build_muscle" }, { goalId: "eat_healthier" }],
      preferences: { preferredCategories: ["Dairy, Bread & Eggs"], onboardingCompleted: true },
    });

    const payload = buildRecommendationSections(storeId, u.id);
    const main = payload.sections.find((s) => s.id === "recommended_for_you")!;
    const catCounts = new Map<string, number>();
    for (const item of main.items) {
      catCounts.set(item.topCategoryName, (catCounts.get(item.topCategoryName) ?? 0) + 1);
    }
    // No single category should monopolize the top rail when the catalog is rich
    expect(Math.max(...catCounts.values())).toBeLessThanOrEqual(2);

    // Zero duplicate products across distinct homepage sections
    const seen = new Set<number>();
    for (const sec of payload.sections) {
      for (const item of sec.items) {
        expect(seen.has(item.card.productId)).toBe(false);
        seen.add(item.card.productId);
      }
    }
  });

  it("11. generates strictly grounded explanations matching actual signals", () => {
    const u = createUserRecord({ email: "explain@example.com", password: "Password123!" });
    saveUserGoalsAndPreferences(u.id, {
      goals: [{ goalId: "save_money" }],
      preferences: { preferredCategories: ["Atta, Rice & Dal"], onboardingCompleted: true },
    });

    const recs = getPersonalizedRecommendations(storeId, u.id, { limit: 15 });
    for (const r of recs) {
      expect(r.explanation.trim().length).toBeGreaterThan(10);
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(1);
      if (r.reasons.includes("preferred_category")) {
        expect(r.topCategoryName).toBe("Atta, Rice & Dal");
      }
      if (r.reasons.includes("goal_match")) {
        expect(r.matchedGoalLabel).toBeTruthy();
      }
    }
  });

  it("12. produces identical ranking for identical inputs (deterministic stability)", () => {
    const u = createUserRecord({ email: "stable@example.com", password: "Password123!" });
    saveUserGoalsAndPreferences(u.id, {
      goals: [{ goalId: "busy_student" }, { goalId: "save_money" }],
      preferences: { preferredCategories: ["Snacks & Munchies"], onboardingCompleted: true },
    });

    const run1 = getPersonalizedRecommendations(storeId, u.id, { limit: 12 }).map((r) => `${r.card.productId}:${r.card.variantId}:${r.score}`);
    const run2 = getPersonalizedRecommendations(storeId, u.id, { limit: 12 }).map((r) => `${r.card.productId}:${r.card.variantId}:${r.score}`);
    expect(run1).toEqual(run2);
  });

  it("13. ignores client-supplied userId and enforces per-user isolation in /api/recommendations", async () => {
    const { user: alice, address: aliceAddr } = createUserWithAddress("alice@example.com");
    const { user: bob } = createUserWithAddress("bob@example.com");

    const eggs = (await keywordSearch(storeId, "eggs")).cards[0];
    setStock(eggs.variantId, 10);
    await placeOrder(alice.id, aliceAddr.id, eggs.variantId, 1);

    mockedCookieValue = encodeURIComponent(
      JSON.stringify({ label: "Gachibowli", lat: 17.4401, lng: 78.3489, storeId, etaMinutes: 10 }),
    );
    // Authenticate as Bob, attempt to spoof Alice's userId via query param
    mockedUser = { id: bob.id, email: bob.email, name: bob.name };
    const res = await getRecommendationsRoute(
      new Request(`http://localhost:3000/api/recommendations?userId=${encodeURIComponent(alice.id)}`),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    // Bob has NO purchase history — Alice's data MUST NOT leak
    expect(body.signals.hasPurchaseHistory).toBe(false);
    expect(body.sections.find((s: { id: string }) => s.id === "you_may_want_again")).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("alice@example.com");

    // Rejects invalid query parameters
    const badRes = await getRecommendationsRoute(
      new Request("http://localhost:3000/api/recommendations?limit=-5"),
    );
    expect(badRes.status).toBe(400);
  });

  it("14. safely filters out invalid or incomplete product candidates", () => {
    const badCandidates: CandidateProduct[] = [
      {
        productId: 1,
        variantId: 1,
        name: "Zero Price Item",
        brand: "Brand",
        unit: "1 pc",
        emoji: "📦",
        tags: "",
        categoryId: 1,
        categoryName: "Dairy",
        topCategoryId: 1,
        topCategoryName: "Dairy, Bread & Eggs",
        price: 0,
        mrp: 50,
        stock: 5,
        maxPerOrder: 5,
      },
      {
        productId: 2,
        variantId: 2,
        name: "Out of Stock Item",
        brand: "Brand",
        unit: "1 pc",
        emoji: "📦",
        tags: "",
        categoryId: 1,
        categoryName: "Dairy",
        topCategoryId: 1,
        topCategoryName: "Dairy, Bread & Eggs",
        price: 50,
        mrp: 50,
        stock: 0,
        maxPerOrder: 5,
      },
      {
        productId: 3,
        variantId: 3,
        name: "",
        brand: "Brand",
        unit: "1 pc",
        emoji: "📦",
        tags: "",
        categoryId: 1,
        categoryName: "Dairy",
        topCategoryId: 1,
        topCategoryName: "Dairy, Bread & Eggs",
        price: 50,
        mrp: 50,
        stock: 5,
        maxPerOrder: 5,
      },
      {
        productId: 4,
        variantId: 4,
        name: "Valid Milk",
        brand: "Amul",
        unit: "500 ml",
        emoji: "🥛",
        tags: "milk dairy",
        categoryId: 1,
        categoryName: "Milk",
        topCategoryId: 1,
        topCategoryName: "Dairy, Bread & Eggs",
        price: 30,
        mrp: 35,
        stock: 10,
        maxPerOrder: 6,
      },
    ];

    const emptySignals: RecommendationSignals = {
      goals: [],
      diet: "none",
      allergies: [],
      preferredCategories: [],
      budget: {
        configured: false,
        period: "monthly",
        budgetAmount: 0,
        remaining: 0,
        targetPrice: 120,
        hardCeiling: 99,
        isTight: false,
        isExhausted: false,
      },
      purchases: {
        productCounts: new Map(),
        productLastPurchasedAt: new Map(),
        topCategoryCounts: new Map(),
        totalValidPurchases: 0,
        recentProductIds: [],
      },
    };

    const result = scoreAndRankProducts(badCandidates, emptySignals, { limit: 10 });
    expect(result).toHaveLength(1);
    expect(result[0].card.productId).toBe(4);
  });
});
