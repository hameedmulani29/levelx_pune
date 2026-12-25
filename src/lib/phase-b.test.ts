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
import { keywordSearch, priceCartAt, resolveLocation } from "./catalog";
import { setTestDatabase } from "./db";
import { seedCatalogue } from "./db/seed-core";
import { getAffordablePicks, getUserProfileBundle, saveUserGoalsAndPreferences } from "./goals";
import { homeLayout } from "./layouts";

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

let sqlite: Database.Database;

beforeEach(() => {
  sqlite = new Database(":memory:");
  setTestDatabase(sqlite);
  seedCatalogue(sqlite, { resetCatalogue: false });
});

describe("Phase B — AI Lavender Contrast (WCAG AA)", () => {
  it("meets WCAG AA for dark ink on lavender and lavender-700 on lavender-50", () => {
    // Previously used white on #9385F5 fails AA (< 4.5:1)
    expect(contrastRatio("#ffffff", "#9385f5")).toBeLessThan(4.5);
    // Updated #17211B (ink) on #9385F5 (lavender) passes AA (>= 4.5:1)
    expect(contrastRatio("#17211b", "#9385f5")).toBeGreaterThanOrEqual(4.5);
    // #4F3FB8 (lavender-700) on #F3F1FE (lavender-50) is 6.88:1 — strongly passes WCAG AA (>= 4.5:1)
    expect(contrastRatio("#4f3fb8", "#f3f1fe")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("Phase B — Discovery Hub, Restock Pricing & Onboarding Data", () => {
  it("returns real DB-backed categories, affordable picks, and rails for empty /s discovery", async () => {
    const loc = await resolveLocation(17.4401, 78.3489);
    expect(loc.store?.id).toBeTruthy();

    const layout = await homeLayout(loc.store!.id, loc.etaMinutes);
    const categoryBlock = layout.blocks.find((b) => b.type === "category_grid");
    expect(categoryBlock && categoryBlock.type === "category_grid" ? categoryBlock.data.items.length : 0).toBeGreaterThan(0);

    const rails = layout.blocks.filter((b) => b.type === "product_rail");
    expect(rails.length).toBeGreaterThan(0);

    const affordable = getAffordablePicks(loc.store!.id, 99, 10);
    expect(affordable.length).toBeGreaterThan(0);
    expect(affordable.every((p) => p.price <= 99 && p.price > 0 && p.stock > 0)).toBe(true);
  });

  it("resolves authoritative positive unitPrice for restock items and drops unavailable variants", async () => {
    const loc = await resolveLocation(17.4401, 78.3489);
    const storeId = loc.store!.id;
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    expect(milk).toBeDefined();

    const priced = await priceCartAt(storeId, [{ variantId: milk.variantId, qty: 1 }]);
    expect(priced.bill.lines).toHaveLength(1);
    expect(priced.bill.lines[0].unitPrice).toBeGreaterThan(0);
    expect(priced.bill.lines[0].unitPrice).toBe(milk.price);

    // Unknown/unavailable variant must not return a zero-price line
    const missing = await priceCartAt(storeId, [{ variantId: 999999, qty: 1 }]);
    expect(missing.bill.lines).toHaveLength(0);
    expect(missing.dropped.length).toBeGreaterThan(0);
  });

  it("preserves preferredCategories saved during onboarding verbatim", () => {
    const user = createUserRecord({ email: "prefs@example.com", password: "Password123!", name: "Maya" });
    saveUserGoalsAndPreferences(user.id, {
      goals: [{ goalId: "eat_healthier" }],
      preferences: {
        diet: "veg",
        allergies: ["peanut"],
        preferredCategories: ["Dairy, Bread & Eggs", "Fruits & Vegetables"],
        shoppingFrequency: "weekly",
        onboardingCompleted: true,
      },
    });

    const bundle = getUserProfileBundle(user.id);
    expect(bundle.preferences.onboardingCompleted).toBe(true);
    expect(bundle.preferences.preferredCategories).toEqual(["Dairy, Bread & Eggs", "Fruits & Vegetables"]);
  });
});
