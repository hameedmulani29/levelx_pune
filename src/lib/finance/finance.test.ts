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

import { GET as getBudgetRoute, PUT as putBudgetRoute } from "@/app/api/budget/route";
import { runShoppingAgent } from "../ai/shopping-agent";
import { createUserRecord } from "../auth";
import { saveBudget } from "../budget";
import { keywordSearch, resolveLocation } from "../catalog";
import { setTestDatabase } from "../db";
import { seedCatalogue } from "../db/seed-core";
import { resetRateLimiter } from "../rate-limit";
import { recordPurchasesAndUpdateRestock } from "../replenishment";
import { validateRequestOrigin } from "../security";
import { computePeriodBounds } from "./config";
import { getFinancialInsights } from "./index";
import { formatPaise, fromPaise, lineTotalPaise, percentOfPaise, toPaise } from "./money";

let sqlite: Database.Database;
let storeId: number;

function insertOrder(params: {
  userId: string;
  grandTotal: number;
  status: string;
  placedAt: string;
  items?: { productId: number; variantId: number; name: string; unit: string; emoji: string; qty: number; unitPrice: number }[];
}) {
  const info = sqlite
    .prepare(
      `INSERT INTO orders (user_id, store_id, address_snapshot, bill, payment_mode, status, eta_minutes, placed_at)
       VALUES (?, ?, '{}', ?, 'UPI', ?, 10, ?)`,
    )
    .run(params.userId, storeId, JSON.stringify({ grandTotal: params.grandTotal }), params.status, params.placedAt);
  const orderId = Number(info.lastInsertRowid);
  if (params.items?.length) {
    recordPurchasesAndUpdateRestock(params.userId, orderId, params.items, params.placedAt);
  }
  return orderId;
}

beforeEach(async () => {
  sqlite = new Database(":memory:");
  setTestDatabase(sqlite);
  seedCatalogue(sqlite, { resetCatalogue: false });
  resetRateLimiter();
  mockedUser = null;
  const loc = await resolveLocation(17.4401, 78.3489);
  storeId = loc.store!.id;
});

describe("Phase C2 — Money (Integer Paise) Precision", () => {
  it("avoids floating-point drift using integer paise arithmetic", () => {
    const sumPaise = toPaise(0.1) + toPaise(0.2);
    expect(sumPaise).toBe(30);
    expect(fromPaise(sumPaise)).toBe(0.3);
    expect(lineTotalPaise(19.99, 3)).toBe(5997);
    expect(fromPaise(5997)).toBe(59.97);
    expect(percentOfPaise(320000, 500000)).toBe(64);
    expect(formatPaise(125000)).toBe("₹1,250");
    expect(formatPaise(-5050)).toBe("-₹50.50");
  });
});

describe("Phase C2 — Period Boundaries", () => {
  it("computes Monday-start weekly bounds and variable month lengths accurately", () => {
    // Wednesday 15 Jan 2025
    const weekly = computePeriodBounds("weekly", new Date(2025, 0, 15, 14, 30));
    expect(weekly.daysTotal).toBe(7);
    expect(weekly.daysElapsed).toBe(3); // Mon, Tue, Wed
    expect(weekly.daysRemaining).toBe(4);
    expect(weekly.start.getDay()).toBe(1); // Monday

    // 30 Mar 2025 (previous month Feb 2025 has 28 days)
    const march = computePeriodBounds("monthly", new Date(2025, 2, 30, 12, 0));
    expect(march.daysTotal).toBe(31);
    expect(march.daysElapsed).toBe(30);
    expect(march.daysRemaining).toBe(1);
    // Equivalent previous end clamped to 28 days of Feb (Mar 1)
    expect(march.prevEquivalentEnd.getMonth()).toBe(2);
    expect(march.prevEquivalentEnd.getDate()).toBe(1);
  });
});

describe("Phase C2 — Financial Insights Engine", () => {
  it("calculates committed, completed, in-progress, remaining, utilization, and excludes cancelled orders", () => {
    const u = createUserRecord({ email: "fin@example.com", password: "Password123!" });
    saveBudget(u.id, { period: "monthly", amount: 5000 });
    const now = new Date(2026, 5, 10, 10, 0); // June 10, 2026 (day 10 of 30)

    insertOrder({ userId: u.id, grandTotal: 2000, status: "delivered", placedAt: new Date(2026, 5, 2, 9, 0).toISOString() });
    insertOrder({ userId: u.id, grandTotal: 1200, status: "placed", placedAt: new Date(2026, 5, 8, 9, 0).toISOString() });
    insertOrder({ userId: u.id, grandTotal: 900, status: "cancelled", placedAt: new Date(2026, 5, 9, 9, 0).toISOString() });

    const fin = getFinancialInsights(u.id, { now });
    expect(fin.budgetAmount).toBe(5000);
    expect(fin.committedSpending).toBe(3200);
    expect(fin.completedSpending).toBe(2000);
    expect(fin.inProgressSpending).toBe(1200);
    expect(fin.cancelledExcluded.count).toBe(1);
    expect(fin.cancelledExcluded.amount).toBe(900);
    expect(fin.remaining).toBe(1800);
    expect(fin.percentUsed).toBe(64);
    expect(fin.orderCount).toBe(2);
    expect(fin.completedOrderCount).toBe(1);
    expect(fin.uncheckedCartIncluded).toBe(false);
  });

  it("handles zero budget and exhausted budget cleanly", () => {
    const u = createUserRecord({ email: "zero@example.com", password: "Password123!" });
    saveBudget(u.id, { period: "monthly", amount: 0 });
    const now = new Date(2026, 5, 5, 12, 0);

    const zero = getFinancialInsights(u.id, { now });
    expect(zero.budgetAmount).toBe(0);
    expect(zero.percentUsed).toBe(0);
    expect(zero.warnings.some((w) => w.id === "zero-budget")).toBe(true);

    saveBudget(u.id, { period: "monthly", amount: 500 });
    insertOrder({ userId: u.id, grandTotal: 650, status: "delivered", placedAt: new Date(2026, 5, 3, 12, 0).toISOString() });
    const over = getFinancialInsights(u.id, { now });
    expect(over.isExhausted).toBe(true);
    expect(over.remaining).toBe(-150);
    expect(over.percentUsed).toBe(130);
    expect(over.warnings.some((w) => w.level === "exceeded")).toBe(true);
  });

  it("enforces period boundaries strictly without leaking orders from outside the period", () => {
    const u = createUserRecord({ email: "bounds@example.com", password: "Password123!" });
    saveBudget(u.id, { period: "monthly", amount: 3000 });
    const now = new Date(2026, 5, 10, 12, 0); // June 10

    // May 31 (previous month — must NOT count in June)
    insertOrder({ userId: u.id, grandTotal: 1500, status: "delivered", placedAt: new Date(2026, 4, 31, 23, 59).toISOString() });
    // June 1 (current month — MUST count)
    insertOrder({ userId: u.id, grandTotal: 400, status: "delivered", placedAt: new Date(2026, 5, 1, 0, 1).toISOString() });

    const fin = getFinancialInsights(u.id, { now });
    expect(fin.committedSpending).toBe(400);
    expect(fin.orderCount).toBe(1);
  });

  it("aggregates categories without double-counting and compares equivalent previous period", async () => {
    const u = createUserRecord({ email: "cat@example.com", password: "Password123!" });
    saveBudget(u.id, { period: "monthly", amount: 5000 });
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    const now = new Date(2026, 5, 10, 12, 0); // June 10 (elapsed = 10 days)

    // Previous equivalent period (May 1–10)
    insertOrder({
      userId: u.id,
      grandTotal: 150,
      status: "delivered",
      placedAt: new Date(2026, 4, 5, 10, 0).toISOString(),
      items: [{ productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 2, unitPrice: 50 }],
    });
    // Outside previous equivalent window (May 20 — must NOT pollute May 1–10 comparison)
    insertOrder({
      userId: u.id,
      grandTotal: 999,
      status: "delivered",
      placedAt: new Date(2026, 4, 20, 10, 0).toISOString(),
      items: [{ productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 5, unitPrice: 100 }],
    });

    // Current period (2 orders + 1 cancelled order)
    insertOrder({
      userId: u.id,
      grandTotal: 250,
      status: "delivered",
      placedAt: new Date(2026, 5, 2, 10, 0).toISOString(),
      items: [{ productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 2, unitPrice: 100 }],
    });
    insertOrder({
      userId: u.id,
      grandTotal: 250,
      status: "delivered",
      placedAt: new Date(2026, 5, 6, 10, 0).toISOString(),
      items: [{ productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 2, unitPrice: 100 }],
    });
    insertOrder({
      userId: u.id,
      grandTotal: 500,
      status: "cancelled",
      placedAt: new Date(2026, 5, 8, 10, 0).toISOString(),
      items: [{ productId: milk.productId, variantId: milk.variantId, name: milk.name, unit: milk.unit, emoji: milk.emoji, qty: 5, unitPrice: 100 }],
    });

    const fin = getFinancialInsights(u.id, { now, storeId });
    expect(fin.committedSpending).toBe(500);
    expect(fin.comparison.available).toBe(true);
    expect(fin.comparison.previousCommitted).toBe(150);
    expect(fin.comparison.deltaAmount).toBe(350);
    expect(fin.highestCategory?.category).toBe("Dairy, Bread & Eggs");
    expect(fin.categorySpend[0].amount).toBe(400); // 200 + 200, cancelled 500 excluded
    expect(fin.categorySpend[0].isRising).toBe(true);
    // Repeat purchase savings suggestion generated
    expect(fin.savingsSuggestions.some((s) => s.type === "repeat_purchase")).toBe(true);
  });

  it("evaluates warning thresholds and labels projections as estimates", () => {
    const u = createUserRecord({ email: "warn@example.com", password: "Password123!" });
    saveBudget(u.id, { period: "monthly", amount: 1000 });

    // Day 1 of month -> projection unavailable (insufficient elapsed days)
    const day1 = new Date(2026, 5, 1, 12, 0);
    insertOrder({ userId: u.id, grandTotal: 750, status: "delivered", placedAt: new Date(2026, 5, 1, 9, 0).toISOString() });
    const f1 = getFinancialInsights(u.id, { now: day1 });
    expect(f1.percentUsed).toBe(75);
    expect(f1.warnings.some((w) => w.level === "caution")).toBe(true);
    expect(f1.projection.available).toBe(false);

    // Day 10 of month -> projection available & labeled as estimate
    const day10 = new Date(2026, 5, 10, 12, 0);
    const f10 = getFinancialInsights(u.id, { now: day10 });
    expect(f10.projection.available).toBe(true);
    expect(f10.projection.projectedTotal).toBe(2250);
    expect(f10.projection.likelyToExceed).toBe(true);
    expect(f10.projection.assumption.toLowerCase()).toContain("estimate");
  });

  it("handles missing historical data gracefully", () => {
    const u = createUserRecord({ email: "fresh@example.com", password: "Password123!" });
    const fin = getFinancialInsights(u.id, { now: new Date(2026, 5, 10, 12, 0) });
    expect(fin.comparison.available).toBe(false);
    expect(fin.projection.available).toBe(false);
    expect(fin.categorySpend).toHaveLength(0);
    expect(fin.highestCategory).toBeNull();
    expect(fin.warnings.some((w) => w.id === "no-orders")).toBe(true);
  });
});

describe("Phase C2 — Budget API Security & AI Deterministic Fallback", () => {
  it("enforces authentication, validates queries, isolates users, and preserves Origin checks", async () => {
    mockedUser = null;
    const unauthRes = await getBudgetRoute(new Request("http://localhost:3000/api/budget"));
    expect(unauthRes.status).toBe(401);

    const alice = createUserRecord({ email: "alice-fin@example.com", password: "Password123!" });
    const bob = createUserRecord({ email: "bob-fin@example.com", password: "Password123!" });
    saveBudget(alice.id, { period: "monthly", amount: 9000 });
    insertOrder({ userId: alice.id, grandTotal: 4500, status: "delivered", placedAt: new Date().toISOString() });

    mockedUser = { id: bob.id, email: bob.email, name: bob.name };
    const bobRes = await getBudgetRoute(new Request(`http://localhost:3000/api/budget?userId=${encodeURIComponent(alice.id)}`));
    expect(bobRes.status).toBe(200);
    const bobBody = await bobRes.json();
    expect(bobBody.committedSpending).toBe(0);
    expect(bobBody.configured).toBe(false);

    const badPeriod = await getBudgetRoute(new Request("http://localhost:3000/api/budget?period=yearly"));
    expect(badPeriod.status).toBe(400);

    // PUT validation
    const putRes = await putBudgetRoute(
      new Request("http://localhost:3000/api/budget", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ period: "weekly", amount: 1500 }),
      }),
    );
    expect(putRes.status).toBe(200);
    const updated = await putRes.json();
    expect(updated.period).toBe("weekly");
    expect(updated.budgetAmount).toBe(1500);

    // Origin validation check preserved
    const evilOrigin = validateRequestOrigin(
      new Request("http://localhost:3000/api/budget", {
        method: "PUT",
        headers: { Origin: "https://evil.example.com" },
      }),
    );
    expect(evilOrigin.allowed).toBe(false);
  });

  it("answers budget questions deterministically without ANTHROPIC_API_KEY", async () => {
    const u = createUserRecord({ email: "ai-fin@example.com", password: "Password123!" });
    saveBudget(u.id, { period: "monthly", amount: 4000 });
    insertOrder({ userId: u.id, grandTotal: 1200, status: "delivered", placedAt: new Date().toISOString() });

    const res = await runShoppingAgent(
      [{ role: "user", content: "How much have I spent this month and am I likely to exceed my budget?" }],
      { storeId, locationLabel: "Gachibowli", userId: u.id, cart: [] },
    );

    expect(res.toolsUsed).toContain("Analyzed budget");
    expect(res.reply).toContain("1,200");
    expect(res.reply).toContain("4,000");
    expect(res.reply.toLowerCase()).toContain("cancelled");
  });
});
