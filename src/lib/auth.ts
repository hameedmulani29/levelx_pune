import "server-only";
import crypto from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "./config";
import { getDb, getSqlite, schema } from "./db";

const SESSION_DAYS = 30;
const SCRYPT_KEYLEN = 64;

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function createSessionRecord(userId: string): { token: string; expiresAt: Date } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  db.insert(schema.sessions)
    .values({
      id: crypto.randomUUID(),
      userId,
      tokenHash: hashToken(token),
      expiresAt: expiresAt.toISOString(),
      createdAt: new Date().toISOString(),
    })
    .run();
  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function revokeCurrentSession() {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (raw) {
    const db = getDb();
    db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(raw))).run();
  }
  await clearSessionCookie();
}

export async function currentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const db = getDb();
  const now = new Date().toISOString();
  const row = db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
      phone: schema.users.phone,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(and(eq(schema.sessions.tokenHash, hashToken(raw)), gt(schema.sessions.expiresAt, now)))
    .get();
  return row ?? null;
}

export function findUserByEmail(email: string) {
  const db = getDb();
  return db.select().from(schema.users).where(eq(schema.users.email, email.trim().toLowerCase())).get() ?? null;
}

export function createUserRecord(input: { email: string; password: string; name?: string }): SessionUser {
  const sqlite = getSqlite();
  const db = getDb();
  const id = crypto.randomUUID();
  const email = input.email.trim().toLowerCase();
  const name = input.name?.trim() || null;
  const now = new Date().toISOString();
  const passwordHash = hashPassword(input.password);

  const tx = sqlite.transaction(() => {
    db.insert(schema.users)
      .values({
        id,
        email,
        passwordHash,
        name,
        phone: null,
        createdAt: now,
      })
      .run();
    db.insert(schema.userPreferences)
      .values({
        userId: id,
        diet: "none",
        allergies: "[]",
        preferredCategories: "[]",
        shoppingFrequency: "weekly",
        onboardingCompleted: false,
        updatedAt: now,
      })
      .run();
  });
  tx.immediate();

  return { id, email, name, phone: null };
}
