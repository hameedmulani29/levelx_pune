import Database from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: () => {},
  }),
}));

import { createUserRecord, findUserByEmail, hashPassword, verifyPassword } from "./auth";
import { getBudgetSummary, saveBudget } from "./budget";
import { haversineMeters, keywordSearch, resolveLocation } from "./catalog";
import { setTestDatabase } from "./db";
import { seedCatalogue } from "./db/seed-core";
import { getAffordablePicks, getUserProfileBundle, recommendForGoals, saveUserGoalsAndPreferences } from "./goals";
import { getRestockReminders, recordPurchasesAndUpdateRestock, updateRestockReminder } from "./replenishment";

let sqlite: Database.Database;

beforeEach(() => {
  sqlite = new Database(":memory:");
  setTestDatabase(sqlite);
  seedCatalogue(sqlite, { resetCatalogue: false });
});

describe("Zuno SQLite core", () => {
  it("seeds catalogue and searches via FTS5", async () => {
    const loc = await resolveLocation(17.4401, 78.3489);
    expect(loc.serviceable).toBe(true);
    expect(loc.store?.name).toContain("Zuno");
    expect(haversineMeters(17.4401, 78.3489, 17.4401, 78.3489)).toBe(0);

    const res = await keywordSearch(loc.store!.id, "paneer");
    expect(res.cards.length).toBeGreaterThan(0);
    expect(res.cards.some((c) => c.name.toLowerCase().includes("paneer"))).toBe(true);
  });

  it("hashes and verifies passwords with scrypt and isolates users", () => {
    const h = hashPassword("SuperSecret123!");
    expect(h).not.toContain("SuperSecret123!");
    expect(verifyPassword("SuperSecret123!", h)).toBe(true);
    expect(verifyPassword("WrongPass!", h)).toBe(false);

    const u1 = createUserRecord({ email: "a@example.com", password: "Password123!", name: "Aarav" });
    const u2 = createUserRecord({ email: "b@example.com", password: "Password123!", name: "Diya" });
    expect(findUserByEmail("A@example.com")?.id).toBe(u1.id);

    saveUserGoalsAndPreferences(u1.id, {
      goals: [{ goalId: "build_muscle" }, { goalId: "save_money" }],
      preferences: { diet: "veg", allergies: ["peanut"], shoppingFrequency: "weekly", onboardingCompleted: true },
    });

    const p1 = getUserProfileBundle(u1.id);
    const p2 = getUserProfileBundle(u2.id);
    expect(p1.goals).toHaveLength(2);
    expect(p1.preferences.diet).toBe("veg");
    expect(p1.preferences.allergies).toEqual(["peanut"]);
    expect(p1.preferences.onboardingCompleted).toBe(true);
    expect(p2.goals).toHaveLength(0);
    expect(p2.preferences.onboardingCompleted).toBe(false);
  });

  it("recommends real in-stock items honoring diet & allergy exclusions", async () => {
    const u = createUserRecord({ email: "veg@example.com", password: "Password123!" });
    saveUserGoalsAndPreferences(u.id, {
      goals: [{ goalId: "build_muscle" }, { goalId: "busy_student" }],
      preferences: { diet: "veg", allergies: ["peanut"], onboardingCompleted: true },
    });
    const loc = await resolveLocation(17.4401, 78.3489);
    const bundle = getUserProfileBundle(u.id);
    const recs = recommendForGoals(loc.store!.id, bundle, { maxPrice: 300, limit: 10 });
    expect(recs.length).toBeGreaterThan(0);
    expect(recs.every((r) => r.card.stock > 0 && r.card.price <= 300)).toBe(true);
    expect(recs.every((r) => !r.card.name.toLowerCase().includes("peanut"))).toBe(true);
    expect(recs.every((r) => !r.card.name.toLowerCase().includes("chicken"))).toBe(true);

    const cheap = getAffordablePicks(loc.store!.id, 99, 6, bundle);
    expect(cheap.every((c) => c.price <= 99 && c.stock > 0)).toBe(true);
  });

  it("calculates deterministic budgets and smart replenishment reminders", async () => {
    const u = createUserRecord({ email: "budget@example.com", password: "Password123!" });
    const loc = await resolveLocation(17.4401, 78.3489);
    const search = await keywordSearch(loc.store!.id, "milk");
    const milk = search.cards[0];
    expect(milk).toBeDefined();

    saveBudget(u.id, { period: "monthly", amount: 2500, savingsTarget: 500 });
    const initialBudget = getBudgetSummary(u.id);
    expect(initialBudget.budgetAmount).toBe(2500);
    expect(initialBudget.spent).toBe(0);
    expect(initialBudget.remaining).toBe(2500);

    // Insert a real order row so FK constraints pass
    const now = new Date().toISOString();
    const orderInfo = sqlite
      .prepare(
        `INSERT INTO orders (user_id, store_id, address_snapshot, bill, payment_mode, status, eta_minutes, placed_at)
         VALUES (?, ?, '{}', ?, 'UPI', 'delivered', 10, ?)`,
      )
      .run(u.id, loc.store!.id, JSON.stringify({ grandTotal: 450 }), now);
    const orderId = Number(orderInfo.lastInsertRowid);

    recordPurchasesAndUpdateRestock(
      u.id,
      orderId,
      [{ variantId: milk.variantId, productId: milk.productId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 2, unitPrice: milk.price }],
      now,
    );

    const afterBudget = getBudgetSummary(u.id);
    expect(afterBudget.spent).toBe(450);
    expect(afterBudget.remaining).toBe(2050);
    expect(afterBudget.percentUsed).toBe(18);
    expect(afterBudget.categorySpend.length).toBeGreaterThan(0);

    const reminders = getRestockReminders(u.id);
    expect(reminders).toHaveLength(1);
    expect(reminders[0].estimateSource).toBe("initial_estimate");

    const updated = updateRestockReminder(u.id, reminders[0].id, { overrideDays: 4 });
    expect(updated?.estimateSource).toBe("user");
    expect(updated?.estimatedDays).toBe(4);

    updateRestockReminder(u.id, reminders[0].id, { snoozeDays: 5 });
    expect(getRestockReminders(u.id)).toHaveLength(0);
    expect(getRestockReminders(u.id, { includeAll: true })).toHaveLength(1);
  });
});
