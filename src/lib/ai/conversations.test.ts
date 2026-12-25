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

import {
  DELETE as deleteConvRoute,
  GET as getConvRoute,
  PATCH as patchConvRoute,
} from "@/app/api/ai/conversations/[id]/route";
import { GET as listConvsRoute, POST as createConvRoute } from "@/app/api/ai/conversations/route";
import { createUserRecord } from "../auth";
import { saveBudget } from "../budget";
import { keywordSearch, resolveLocation } from "../catalog";
import { setTestDatabase } from "../db";
import { seedCatalogue } from "../db/seed-core";
import { resetRateLimiter } from "../rate-limit";
import { validateRequestOrigin } from "../security";
import {
  appendTurnTransaction,
  buildBoundedContext,
  createConversation,
  DEFAULT_CONTEXT_WINDOW,
  deleteConversation,
  getConversationWithMessages,
  listConversations,
  renameConversation,
  sanitizeProductSnapshots,
} from "./conversations";
import { runShoppingAgent } from "./shopping-agent";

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

describe("Phase C3.1 — Persistent AI Conversations & Lifecycle", () => {
  it("supports create, append, reload in chronological order, switch, rename, and delete", () => {
    const u = createUserRecord({ email: "conv@example.com", password: "Password123!" });

    const c1 = createConversation(u.id);
    const c2 = createConversation(u.id, "Weekly veggies");

    const t1 = appendTurnTransaction({
      userId: u.id,
      conversationId: c1.id,
      userText: "Suggest milk options",
      assistantText: "Here are milk options.",
      toolsUsed: ["Searched catalog"],
      mode: "deterministic_fallback",
    });
    expect(t1.title).toBe("Suggest milk options");

    appendTurnTransaction({
      userId: u.id,
      conversationId: c1.id,
      userText: "Thanks!",
      assistantText: "Happy to help!",
      mode: "deterministic_fallback",
    });

    const list = listConversations(u.id);
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(c1.id); // most recent activity first
    expect(list[0].messageCount).toBe(4);

    const loaded1 = getConversationWithMessages(u.id, c1.id, { storeId });
    expect(loaded1!.messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(loaded1!.messages[0].content).toBe("Suggest milk options");
    expect(loaded1!.messages[3].content).toBe("Happy to help!");

    // Switch to c2 — zero leakage from c1
    const loaded2 = getConversationWithMessages(u.id, c2.id, { storeId });
    expect(loaded2!.messages).toHaveLength(0);

    // Rename
    const renamed = renameConversation(u.id, c2.id, "Fresh veggies list");
    expect(renamed!.title).toBe("Fresh veggies list");

    // Delete cascades messages cleanly
    expect(deleteConversation(u.id, c1.id)).toBe(true);
    expect(getConversationWithMessages(u.id, c1.id)).toBeNull();
    const remainingMsgs = (sqlite.prepare(`SELECT COUNT(*) as c FROM ai_messages WHERE conversation_id = ?`).get(c1.id) as { c: number }).c;
    expect(remainingMsgs).toBe(0);
  });
});

describe("Phase C3.1 — Product Card & Tool Metadata Persistence", () => {
  it("persists validated product snapshots and revalidates live price & stock on reload", async () => {
    const u = createUserRecord({ email: "prod@example.com", password: "Password123!" });
    const milk = (await keywordSearch(storeId, "milk")).cards[0];

    // Invalid product ID is rejected safely
    const sanitized = sanitizeProductSnapshots([
      milk,
      { ...milk, productId: 999999, variantId: 999999, name: "Fake Item" },
    ]);
    expect(sanitized).toHaveLength(1);
    expect(sanitized[0].variantId).toBe(milk.variantId);

    const saved = appendTurnTransaction({
      userId: u.id,
      userText: "Find milk",
      assistantText: "Found milk.",
      products: [milk],
      toolsUsed: ["Searched catalog"],
      toolExecutions: [{ name: "Searched catalog", status: "ok", summary: "1 match", at: new Date().toISOString() }],
      mode: "deterministic_fallback",
    });

    // Change live price and confirm reload surfaces live price + priceChanged flag
    const newPrice = milk.price + 15;
    sqlite.prepare(`UPDATE inventory SET price = ? WHERE store_id = ? AND variant_id = ?`).run(newPrice, storeId, milk.variantId);

    const reloaded = getConversationWithMessages(u.id, saved.conversationId, { storeId });
    const assistantMsg = reloaded!.messages[1];
    expect(assistantMsg.products).toHaveLength(1);
    expect(assistantMsg.products![0].price).toBe(newPrice);
    expect(assistantMsg.products![0].snapshotPrice).toBe(milk.price);
    expect(assistantMsg.products![0].priceChanged).toBe(true);
    expect(assistantMsg.products![0].unavailable).toBe(false);
    expect(assistantMsg.toolsUsed).toEqual(["Searched catalog"]);
    expect(assistantMsg.toolExecutions![0].status).toBe("ok");
    expect(assistantMsg.mode).toBe("deterministic_fallback");

    // Mark product out of stock -> reload marks unavailable=true & stock=0
    sqlite.prepare(`UPDATE inventory SET stock = 0 WHERE store_id = ? AND variant_id = ?`).run(storeId, milk.variantId);
    const reloadedOos = getConversationWithMessages(u.id, saved.conversationId, { storeId });
    expect(reloadedOos!.messages[1].products![0].unavailable).toBe(true);
    expect(reloadedOos!.messages[1].products![0].stock).toBe(0);
  });

  it("records failed tool execution metadata accurately", () => {
    const u = createUserRecord({ email: "toolerr@example.com", password: "Password123!" });
    const saved = appendTurnTransaction({
      userId: u.id,
      userText: "Hello",
      assistantText: "Fell back to deterministic engine.",
      toolExecutions: [
        { name: "LLM provider", status: "error", summary: "Timeout", at: new Date().toISOString() },
        { name: "Searched catalog", status: "ok", at: new Date().toISOString() },
      ],
      mode: "deterministic_fallback",
    });

    const reloaded = getConversationWithMessages(u.id, saved.conversationId, { storeId });
    expect(reloaded!.messages[1].toolExecutions).toHaveLength(2);
    expect(reloaded!.messages[1].toolExecutions![0].status).toBe("error");
    expect(reloaded!.messages[1].toolExecutions![1].status).toBe("ok");
  });
});

describe("Phase C3.1 — Bounded Context Memory & Follow-ups", () => {
  it("bounds context window and resolves 'which one is cheaper?' using live catalog prices", async () => {
    const u = createUserRecord({ email: "ctx@example.com", password: "Password123!" });
    const conv = createConversation(u.id, "Long chat");

    // Add more messages than DEFAULT_CONTEXT_WINDOW
    for (let i = 0; i < DEFAULT_CONTEXT_WINDOW + 4; i++) {
      appendTurnTransaction({
        userId: u.id,
        conversationId: conv.id,
        userText: `Old question ${i}`,
        assistantText: `Old reply ${i}`,
      });
    }

    const bounded = buildBoundedContext(u.id, conv.id, DEFAULT_CONTEXT_WINDOW);
    expect(bounded.messages).toHaveLength(DEFAULT_CONTEXT_WINDOW);
    expect(bounded.truncated).toBe(true);

    // Run deterministic assistant Turn 1: recommend breakfast/budget products
    const r1 = await runShoppingAgent(
      [{ role: "user", content: "I have ₹500. Suggest affordable breakfast options." }],
      { storeId, locationLabel: "Gachibowli", userId: u.id, cart: [], conversationId: null },
    );
    expect(r1.conversationId).toBeTruthy();
    expect(r1.products.length).toBeGreaterThan(0);

    // Run follow-up Turn 2: "Which one is cheaper?"
    const r2 = await runShoppingAgent(
      [{ role: "user", content: "Which one is cheaper?" }],
      { storeId, locationLabel: "Gachibowli", userId: u.id, cart: [], conversationId: r1.conversationId },
    );
    expect(r2.toolsUsed).toContain("Compared prior picks");
    expect(r2.reply.toLowerCase()).toContain("live");
    expect(r2.products.length).toBeGreaterThan(0);

    // Verify current database budget overrides stale chat mentions
    saveBudget(u.id, { period: "monthly", amount: 3000 });
    const r3 = await runShoppingAgent(
      [{ role: "user", content: "How much have I spent this month?" }],
      { storeId, locationLabel: "Gachibowli", userId: u.id, cart: [], conversationId: r1.conversationId },
    );
    expect(r3.reply).toContain("3,000");
  });
});

describe("Phase C3.1 — Security, Ownership & API Route Protections", () => {
  it("enforces authentication, strict cross-user ownership, validation, and Origin protection", async () => {
    mockedUser = null;
    expect((await listConvsRoute()).status).toBe(401);

    const alice = createUserRecord({ email: "alice-ai@example.com", password: "Password123!" });
    const bob = createUserRecord({ email: "bob-ai@example.com", password: "Password123!" });

    // Alice creates a conversation
    mockedUser = { id: alice.id, email: alice.email, name: alice.name };
    const createRes = await createConvRoute(
      new Request("http://localhost:3000/api/ai/conversations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "Alice private chat" }),
      }),
    );
    expect(createRes.status).toBe(201);
    const { conversation: aliceConv } = await createRes.json();

    // Bob cannot read, rename, or delete Alice's conversation
    mockedUser = { id: bob.id, email: bob.email, name: bob.name };
    const bobGet = await getConvRoute(new Request(`http://localhost:3000/api/ai/conversations/${aliceConv.id}`), {
      params: Promise.resolve({ id: aliceConv.id }),
    });
    expect(bobGet.status).toBe(404);

    const bobPatch = await patchConvRoute(
      new Request(`http://localhost:3000/api/ai/conversations/${aliceConv.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "Hacked" }),
      }),
      { params: Promise.resolve({ id: aliceConv.id }) },
    );
    expect(bobPatch.status).toBe(404);

    const bobDel = await deleteConvRoute(new Request(`http://localhost:3000/api/ai/conversations/${aliceConv.id}`, { method: "DELETE" }), {
      params: Promise.resolve({ id: aliceConv.id }),
    });
    expect(bobDel.status).toBe(404);

    // Bob cannot append to Alice's conversation via agent
    await expect(
      runShoppingAgent(
        [{ role: "user", content: "Hi" }],
        { storeId, locationLabel: "Gachibowli", userId: bob.id, cart: [], conversationId: aliceConv.id },
      ),
    ).rejects.toThrow("conversation_not_found");

    // Empty title rejected by Zod
    mockedUser = { id: alice.id, email: alice.email, name: alice.name };
    const badPatch = await patchConvRoute(
      new Request(`http://localhost:3000/api/ai/conversations/${aliceConv.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "   " }),
      }),
      { params: Promise.resolve({ id: aliceConv.id }) },
    );
    expect(badPatch.status).toBe(400);

    // Origin validation blocks untrusted state-changing requests
    expect(
      validateRequestOrigin(
        new Request("http://localhost:3000/api/ai/conversations", {
          method: "POST",
          headers: { Origin: "https://evil.example.com" },
        }),
      ).allowed,
    ).toBe(false);
  });
});
