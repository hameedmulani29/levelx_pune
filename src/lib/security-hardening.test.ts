import Database from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

let mockedCookieMap: Record<string, string> = {};
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (mockedCookieMap[name] ? { value: mockedCookieMap[name] } : undefined),
    set: (name: string, value: string) => {
      if (value) mockedCookieMap[name] = value;
      else delete mockedCookieMap[name];
    },
  }),
}));

import { POST as loginRoute } from "@/app/api/auth/login/route";
import { GET as getOrderRoute, POST as cancelOrderRoute } from "@/app/api/orders/[id]/route";
import { GET as searchRoute } from "@/app/api/search/route";
import { refundDecision } from "./ai/support-agent";
import { createSessionRecord, createUserRecord, currentUser } from "./auth";
import { getLocation, keywordSearch, resolveLocation } from "./catalog";
import { getDb, schema, setTestDatabase } from "./db";
import { seedCatalogue } from "./db/seed-core";
import { validateServerEnv } from "./env";
import { parseBody } from "./http";
import { createPaymentSession, payAndPlaceOrder } from "./orders";
import { getClientIp, resetRateLimiter } from "./rate-limit";
import { getAllowedOrigins, sanitizeInternalNextPath, validateRequestOrigin } from "./security";

let sqlite: Database.Database;
let storeId: number;

beforeEach(async () => {
  sqlite = new Database(":memory:");
  setTestDatabase(sqlite);
  seedCatalogue(sqlite, { resetCatalogue: false });
  resetRateLimiter();
  mockedCookieMap = {};
  const loc = await resolveLocation(17.4401, 78.3489);
  storeId = loc.store!.id;
  mockedCookieMap["tz_loc"] = encodeURIComponent(
    JSON.stringify({ label: "Gachibowli", lat: 17.4401, lng: 78.3489, storeId, etaMinutes: 10 }),
  );
});

describe("Stage 4/5 — Security Hardening Regression Tests", () => {
  it("SEC-1: sanitizeInternalNextPath blocks external and protocol-relative open redirects", () => {
    expect(sanitizeInternalNextPath("/orders")).toBe("/orders");
    expect(sanitizeInternalNextPath("/s?q=milk&sort=price_asc")).toBe("/s?q=milk&sort=price_asc");
    expect(sanitizeInternalNextPath("/onboarding#goals")).toBe("/onboarding#goals");

    expect(sanitizeInternalNextPath("https://evil.example/phish")).toBe("/");
    expect(sanitizeInternalNextPath("http://evil.example")).toBe("/");
    expect(sanitizeInternalNextPath("//evil.example/path")).toBe("/");
    expect(sanitizeInternalNextPath("/\\evil.example")).toBe("/");
    expect(sanitizeInternalNextPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeInternalNextPath("")).toBe("/");
    expect(sanitizeInternalNextPath(null)).toBe("/");
    expect(sanitizeInternalNextPath(undefined, "/welcome")).toBe("/welcome");
  });

  it("SEC-3: getAllowedOrigins fails closed in production when no origin is configured", () => {
    const prodUnset = getAllowedOrigins({ NODE_ENV: "production" });
    expect(prodUnset.size).toBe(0);

    const check = validateRequestOrigin(
      new Request("https://zuno.example.com/api/goals", {
        method: "PUT",
        headers: { Origin: "http://localhost:3000" },
      }),
      { NODE_ENV: "production" },
    );
    expect(check.allowed).toBe(false);
    expect(check.reason).toBe("untrusted_origin");

    const prodSet = getAllowedOrigins({
      NODE_ENV: "production",
      APP_ORIGIN: "https://shop.zuno.app",
    });
    expect(prodSet.has("https://shop.zuno.app")).toBe(true);
    expect(prodSet.has("http://localhost:3000")).toBe(false);
  });

  it("SEC-6: validateServerEnv flags missing APP_ORIGIN in production without leaking secrets", () => {
    const badProd = validateServerEnv({ NODE_ENV: "production", ANTHROPIC_API_KEY: "super-secret-value" });
    expect(badProd.valid).toBe(false);
    expect(badProd.errors.some((e) => e.includes("APP_ORIGIN"))).toBe(true);
    expect(JSON.stringify(badProd)).not.toContain("super-secret-value");
    expect(badProd.aiConfigured).toBe(true);

    const goodProd = validateServerEnv({
      NODE_ENV: "production",
      APP_ORIGIN: "https://shop.zuno.app",
      DATABASE_PATH: "/data/zuno.db",
    });
    expect(goodProd.valid).toBe(true);
    expect(goodProd.warnings).toHaveLength(0);
    expect(goodProd.aiConfigured).toBe(false);
  });

  it("G-01: parseBody enforces byte-size limit (413) and rejects malformed JSON (400)", async () => {
    const TestSchema = z.object({ msg: z.string() });

    const oversizedHeader = new Request("http://localhost:3000/api/test", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": "999999" },
      body: JSON.stringify({ msg: "hi" }),
    });
    const [, hErr] = await parseBody(oversizedHeader, TestSchema, 1024);
    expect(hErr?.status).toBe(413);

    const oversizedBody = new Request("http://localhost:3000/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ msg: "x".repeat(2048) }),
    });
    const [, bErr] = await parseBody(oversizedBody, TestSchema, 1024);
    expect(bErr?.status).toBe(413);

    const badJson = new Request("http://localhost:3000/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not valid json",
    });
    const [, jErr] = await parseBody(badJson, TestSchema);
    expect(jErr?.status).toBe(400);

    const valid = new Request("http://localhost:3000/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ msg: "ok" }),
    });
    const [data, vErr] = await parseBody(valid, TestSchema);
    expect(vErr).toBeNull();
    expect(data).toEqual({ msg: "ok" });
  });

  it("G-03: login returns uniform 401 message for unknown email and wrong password", async () => {
    createUserRecord({ email: "known@example.com", password: "ValidPassword123!" });

    const unknownRes = await loginRoute(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "unknown@example.com", password: "WrongPassword1!" }),
      }),
    );
    const wrongPwRes = await loginRoute(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "known@example.com", password: "WrongPassword1!" }),
      }),
    );

    expect(unknownRes.status).toBe(401);
    expect(wrongPwRes.status).toBe(401);
    expect(await unknownRes.json()).toEqual({ error: "Invalid email or password." });
    expect(await wrongPwRes.json()).toEqual({ error: "Invalid email or password." });
  });

  it("G-04: getLocation sanitizes and rejects tampered tz_loc cookies", async () => {
    mockedCookieMap["tz_loc"] = encodeURIComponent(JSON.stringify({ label: "Bad", lat: 999, lng: 78, storeId: 1 }));
    expect(await getLocation()).toBeNull();

    mockedCookieMap["tz_loc"] = encodeURIComponent(
      JSON.stringify({ label: "  Gachibowli  ", lat: 17.44, lng: 78.34, storeId: -5, etaMinutes: 99999, addressId: 1.5 }),
    );
    const loc = await getLocation();
    expect(loc).toEqual({
      label: "Gachibowli",
      lat: 17.44,
      lng: 78.34,
      storeId: null,
      etaMinutes: null,
      addressId: null,
    });
  });

  it("G-07: /api/search rejects invalid offset values and handles SQLi/XSS query strings safely", async () => {
    expect((await searchRoute(new Request("http://localhost:3000/api/search?q=milk&offset=abc"))).status).toBe(400);
    expect((await searchRoute(new Request("http://localhost:3000/api/search?q=milk&offset=-5"))).status).toBe(400);
    expect((await searchRoute(new Request("http://localhost:3000/api/search?q=milk&offset=99999"))).status).toBe(400);

    const sqliRes = await searchRoute(
      new Request("http://localhost:3000/api/search?q=" + encodeURIComponent("' OR 1=1; DROP TABLE users;--")),
    );
    expect(sqliRes.status).toBe(200);
    const userCount = (sqlite.prepare(`SELECT COUNT(*) as c FROM users`).get() as { c: number }).c;
    expect(userCount).toBe(0);

    const xssRes = await searchRoute(
      new Request("http://localhost:3000/api/search?q=" + encodeURIComponent("<script>alert(1)</script>")),
    );
    expect(xssRes.status).toBe(200);
  });

  it("G-06 & G-08: refundDecision rejects invalid amounts and getClientIp caps key length", () => {
    const order = {
      status: "delivered" as const,
      deliveredAt: new Date().toISOString(),
      bill: {
        lines: [],
        itemsTotal: 200,
        mrpTotal: 200,
        savings: 0,
        deliveryFee: 0,
        deliveryFeeWaived: true,
        handlingFee: 0,
        smallCartFee: 0,
        surgeFee: 0,
        tip: 0,
        donation: 0,
        grandTotal: 200,
      },
    };
    expect(refundDecision(order, -10)).toBe("needs_review");
    expect(refundDecision(order, Number.NaN)).toBe("needs_review");
    expect(refundDecision(order, 50)).toBe("auto_approved");

    const longIpReq = new Request("http://localhost:3000/api/search", {
      headers: { "x-forwarded-for": "1".repeat(200) },
    });
    expect(getClientIp(longIpReq).length).toBe(64);
  });

  it("IDOR & Session Expiry: prevents cross-user order access and rejects expired sessions", async () => {
    const alice = createUserRecord({ email: "alice-g@example.com", password: "Password123!" });
    const bob = createUserRecord({ email: "bob-g@example.com", password: "Password123!" });

    const addrA = getDb()
      .insert(schema.addresses)
      .values({ userId: alice.id, label: "Home", line1: "123 Rd", area: "Gachibowli", lat: 17.4401, lng: 78.3489, createdAt: new Date().toISOString() })
      .returning()
      .get();
    const milk = (await keywordSearch(storeId, "milk")).cards[0];
    const sess = await createPaymentSession(alice.id, addrA.id, [{ variantId: milk.variantId, qty: 1 }], {});
    const { orderId } = await payAndPlaceOrder(alice.id, sess.sessionId, "UPI");

    // Sign in as Bob and try to read / cancel Alice's order
    const bobSession = createSessionRecord(bob.id);
    mockedCookieMap["zuno_session"] = bobSession.token;
    expect((await getOrderRoute(new Request(`http://localhost:3000/api/orders/${orderId}`), { params: Promise.resolve({ id: String(orderId) }) })).status).toBe(404);
    expect((await cancelOrderRoute(new Request(`http://localhost:3000/api/orders/${orderId}`, { method: "POST" }), { params: Promise.resolve({ id: String(orderId) }) })).status).toBe(404);

    // Expire Bob's session in DB -> currentUser() returns null
    sqlite.prepare(`UPDATE sessions SET expires_at = ? WHERE user_id = ?`).run(new Date(Date.now() - 60_000).toISOString(), bob.id);
    expect(await currentUser()).toBeNull();
  });
});
