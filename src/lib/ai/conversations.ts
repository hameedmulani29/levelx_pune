import "server-only";
import crypto from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSqlite, schema } from "../db";
import type { ProductCard } from "../types";

export const DEFAULT_CONTEXT_WINDOW = 12;
export const MAX_PERSISTED_PRODUCTS = 10;
export const MAX_CONVERSATION_TITLE_LEN = 64;

export const ToolExecutionSchema = z.object({
  name: z.string().min(1).max(80),
  status: z.enum(["ok", "error"]),
  summary: z.string().max(240).optional(),
  at: z.string().min(1).max(40),
});

export type ToolExecutionRecord = z.infer<typeof ToolExecutionSchema>;

export const ProductSnapshotSchema = z.object({
  productId: z.number().int().positive(),
  variantId: z.number().int().positive(),
  name: z.string().min(1).max(160),
  brand: z.string().max(80).default(""),
  unit: z.string().max(60).default(""),
  emoji: z.string().max(16).default("🛒"),
  categoryId: z.number().int().nonnegative().default(0),
  snapshotPrice: z.number().positive(),
  snapshotMrp: z.number().nonnegative().default(0),
  reason: z.string().max(200).optional(),
  sourceTool: z.string().max(60).optional(),
});

export type ProductSnapshot = z.infer<typeof ProductSnapshotSchema>;

export const MessageMetadataSchema = z.object({
  products: z.array(ProductSnapshotSchema).max(MAX_PERSISTED_PRODUCTS).optional(),
  toolsUsed: z.array(z.string().max(80)).max(12).optional(),
  toolExecutions: z.array(ToolExecutionSchema).max(12).optional(),
  mode: z.enum(["llm", "deterministic_fallback"]).optional(),
  error: z.boolean().optional(),
});

export type MessageMetadata = z.infer<typeof MessageMetadataSchema>;

/** ProductCard enriched with live-revalidation flags when reconstructed from history. */
export interface RehydratedProductCard extends ProductCard {
  snapshotPrice?: number;
  priceChanged?: boolean;
  unavailable?: boolean;
  reason?: string;
  sourceTool?: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string | null;
  messageCount: number;
}

export interface PersistedMessageView {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  products?: RehydratedProductCard[];
  toolsUsed?: string[];
  toolExecutions?: ToolExecutionRecord[];
  mode?: "llm" | "deterministic_fallback";
  error?: boolean;
}

export interface BoundedContext {
  messages: { role: "user" | "assistant"; content: string }[];
  /** Distinct product snapshots from recent assistant turns (for follow-ups like "which one is cheaper?"). */
  priorProducts: ProductSnapshot[];
  truncated: boolean;
}

/** Generate a concise, readable conversation title from the first user message. */
export function deriveConversationTitle(firstUserMessage: string): string {
  const cleaned = firstUserMessage.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Shopping chat";
  if (cleaned.length <= MAX_CONVERSATION_TITLE_LEN) return cleaned;
  return `${cleaned.slice(0, MAX_CONVERSATION_TITLE_LEN - 1).trimEnd()}…`;
}

/** Validate raw metadata JSON safely; returns empty object on malformed/invalid payloads. */
export function parseMessageMetadata(raw: string | null | undefined): MessageMetadata {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    const result = MessageMetadataSchema.safeParse(parsed);
    return result.success ? result.data : {};
  } catch {
    return {};
  }
}

/** Convert live ProductCards into validated ProductSnapshots validated against catalog IDs. */
export function sanitizeProductSnapshots(
  cards: ProductCard[],
  opts: { sourceTool?: string; reasons?: Map<number, string> } = {},
): ProductSnapshot[] {
  if (cards.length === 0) return [];
  const db = getDb();
  const variantIds = [...new Set(cards.map((c) => c.variantId).filter((id) => Number.isInteger(id) && id > 0))];
  if (variantIds.length === 0) return [];

  // Verify every product/variant pair exists in the real SQLite catalog (single batched query).
  const validRows = db
    .select({
      variantId: schema.variants.id,
      productId: schema.variants.productId,
      name: schema.products.name,
      brand: schema.products.brand,
      unit: schema.variants.unitLabel,
      emoji: schema.products.emoji,
      categoryId: schema.products.categoryId,
    })
    .from(schema.variants)
    .innerJoin(schema.products, eq(schema.variants.productId, schema.products.id))
    .where(inArray(schema.variants.id, variantIds))
    .all();

  const validByVariant = new Map(validRows.map((r) => [r.variantId, r]));
  const out: ProductSnapshot[] = [];

  for (const c of cards) {
    const ref = validByVariant.get(c.variantId);
    if (!ref || ref.productId !== c.productId) continue;
    if (!Number.isFinite(c.price) || c.price <= 0) continue;
    out.push({
      productId: ref.productId,
      variantId: ref.variantId,
      name: ref.name,
      brand: ref.brand,
      unit: ref.unit,
      emoji: ref.emoji,
      categoryId: ref.categoryId,
      snapshotPrice: Number(c.price),
      snapshotMrp: Number.isFinite(c.mrp) ? Number(c.mrp) : 0,
      reason: opts.reasons?.get(c.variantId),
      sourceTool: opts.sourceTool,
    });
    if (out.length >= MAX_PERSISTED_PRODUCTS) break;
  }

  return out;
}

/**
 * Rehydrate historical product snapshots against live store inventory (single batched query).
 * Never lets stale snapshot prices become checkout prices.
 */
function rehydrateSnapshots(snapshots: ProductSnapshot[], storeId: number | null): RehydratedProductCard[] {
  if (snapshots.length === 0) return [];
  const db = getDb();
  const variantIds = [...new Set(snapshots.map((s) => s.variantId))];

  const liveMap = new Map<number, { price: number; mrp: number; stock: number; maxPerOrder: number }>();
  if (storeId && variantIds.length > 0) {
    const liveRows = db
      .select({
        variantId: schema.inventory.variantId,
        price: schema.inventory.price,
        mrp: schema.variants.mrp,
        stock: schema.inventory.stock,
        maxPerOrder: schema.inventory.maxPerOrder,
      })
      .from(schema.inventory)
      .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
      .where(and(eq(schema.inventory.storeId, storeId), inArray(schema.inventory.variantId, variantIds)))
      .all();
    for (const r of liveRows) {
      liveMap.set(r.variantId, {
        price: Number(r.price),
        mrp: Number(r.mrp),
        stock: r.stock,
        maxPerOrder: r.maxPerOrder,
      });
    }
  }

  return snapshots.map((s) => {
    const live = liveMap.get(s.variantId);
    if (!storeId) {
      // Without a selected store, show snapshot safely with stock=0 so ADD cannot use stale pricing.
      return {
        productId: s.productId,
        variantId: s.variantId,
        name: s.name,
        brand: s.brand,
        unit: s.unit,
        emoji: s.emoji,
        price: s.snapshotPrice,
        mrp: s.snapshotMrp,
        stock: 0,
        maxPerOrder: 0,
        categoryId: s.categoryId,
        snapshotPrice: s.snapshotPrice,
        priceChanged: false,
        unavailable: true,
        reason: s.reason,
        sourceTool: s.sourceTool,
      };
    }

    if (!live || live.stock <= 0 || live.price <= 0) {
      return {
        productId: s.productId,
        variantId: s.variantId,
        name: s.name,
        brand: s.brand,
        unit: s.unit,
        emoji: s.emoji,
        price: live?.price && live.price > 0 ? live.price : s.snapshotPrice,
        mrp: live?.mrp ?? s.snapshotMrp,
        stock: 0,
        maxPerOrder: 0,
        categoryId: s.categoryId,
        snapshotPrice: s.snapshotPrice,
        priceChanged: Boolean(live && live.price > 0 && Math.abs(live.price - s.snapshotPrice) > 0.009),
        unavailable: true,
        reason: s.reason,
        sourceTool: s.sourceTool,
      };
    }

    return {
      productId: s.productId,
      variantId: s.variantId,
      name: s.name,
      brand: s.brand,
      unit: s.unit,
      emoji: s.emoji,
      price: live.price,
      mrp: live.mrp,
      stock: live.stock,
      maxPerOrder: live.maxPerOrder,
      categoryId: s.categoryId,
      snapshotPrice: s.snapshotPrice,
      priceChanged: Math.abs(live.price - s.snapshotPrice) > 0.009,
      unavailable: false,
      reason: s.reason,
      sourceTool: s.sourceTool,
    };
  });
}

/** List authenticated user's conversations ordered by most recent activity. */
export function listConversations(userId: string, limit = 30): ConversationSummary[] {
  const sqlite = getSqlite();
  const rows = sqlite
    .prepare(
      `SELECT
         c.id,
         c.title,
         c.created_at,
         c.updated_at,
         c.last_message_at,
         COUNT(m.id) as message_count
       FROM ai_conversations c
       LEFT JOIN ai_messages m ON m.conversation_id = c.id
       WHERE c.user_id = ?
       GROUP BY c.id
       ORDER BY COALESCE(c.last_message_at, c.updated_at) DESC, c.created_at DESC
       LIMIT ?`,
    )
    .all(userId, limit) as {
    id: string;
    title: string;
    created_at: string;
    updated_at: string;
    last_message_at: string | null;
    message_count: number;
  }[];

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    lastMessageAt: r.last_message_at ?? r.updated_at,
    messageCount: Number(r.message_count) || 0,
  }));
}

/** Create a new conversation owned strictly by the authenticated user. */
export function createConversation(userId: string, title?: string): ConversationSummary {
  const db = getDb();
  const now = new Date().toISOString();
  const id = `conv-${crypto.randomUUID()}`;
  const cleanTitle = title?.trim() ? deriveConversationTitle(title) : "New shopping chat";

  db.insert(schema.aiConversations)
    .values({
      id,
      userId,
      title: cleanTitle,
      createdAt: now,
      updatedAt: now,
      lastMessageAt: null,
    })
    .run();

  return {
    id,
    title: cleanTitle,
    createdAt: now,
    updatedAt: now,
    lastMessageAt: null,
    messageCount: 0,
  };
}

/** Verify ownership and return conversation metadata with chronologically ordered, live-revalidated messages. */
export function getConversationWithMessages(
  userId: string,
  conversationId: string,
  opts: { storeId?: number | null; limit?: number } = {},
): { conversation: ConversationSummary; messages: PersistedMessageView[] } | null {
  const db = getDb();
  const conv = db
    .select()
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.id, conversationId), eq(schema.aiConversations.userId, userId)))
    .get();

  if (!conv) return null;

  const msgLimit = Math.min(200, Math.max(1, opts.limit ?? 80));
  const rawMessages = db
    .select()
    .from(schema.aiMessages)
    .where(eq(schema.aiMessages.conversationId, conversationId))
    .orderBy(asc(schema.aiMessages.id))
    .limit(msgLimit)
    .all();

  const messages: PersistedMessageView[] = rawMessages.map((m) => {
    const meta = parseMessageMetadata(m.metadata);
    const products = meta.products?.length ? rehydrateSnapshots(meta.products, opts.storeId ?? null) : undefined;
    return {
      id: m.id,
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
      createdAt: m.createdAt,
      ...(products ? { products } : {}),
      ...(meta.toolsUsed?.length ? { toolsUsed: meta.toolsUsed } : {}),
      ...(meta.toolExecutions?.length ? { toolExecutions: meta.toolExecutions } : {}),
      ...(meta.mode ? { mode: meta.mode } : {}),
      ...(meta.error ? { error: true } : {}),
    };
  });

  return {
    conversation: {
      id: conv.id,
      title: conv.title,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
      lastMessageAt: conv.lastMessageAt ?? conv.updatedAt,
      messageCount: messages.length,
    },
    messages,
  };
}

/** Rename a conversation after strict ownership verification. */
export function renameConversation(userId: string, conversationId: string, title: string): ConversationSummary | null {
  const db = getDb();
  const cleanTitle = deriveConversationTitle(title);
  const now = new Date().toISOString();

  const existing = db
    .select()
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.id, conversationId), eq(schema.aiConversations.userId, userId)))
    .get();
  if (!existing) return null;

  db.update(schema.aiConversations)
    .set({ title: cleanTitle, updatedAt: now })
    .where(and(eq(schema.aiConversations.id, conversationId), eq(schema.aiConversations.userId, userId)))
    .run();

  const countRow = getSqlite()
    .prepare(`SELECT COUNT(*) as c FROM ai_messages WHERE conversation_id = ?`)
    .get(conversationId) as { c: number };

  return {
    id: existing.id,
    title: cleanTitle,
    createdAt: existing.createdAt,
    updatedAt: now,
    lastMessageAt: existing.lastMessageAt ?? existing.updatedAt,
    messageCount: Number(countRow.c) || 0,
  };
}

/** Delete a conversation and its messages transactionally after strict ownership check. */
export function deleteConversation(userId: string, conversationId: string): boolean {
  const sqlite = getSqlite();
  const tx = sqlite.transaction(() => {
    const row = sqlite
      .prepare(`SELECT id FROM ai_conversations WHERE id = ? AND user_id = ?`)
      .get(conversationId, userId) as { id: string } | undefined;
    if (!row) return false;

    sqlite.prepare(`DELETE FROM ai_messages WHERE conversation_id = ?`).run(conversationId);
    const del = sqlite.prepare(`DELETE FROM ai_conversations WHERE id = ? AND user_id = ?`).run(conversationId, userId);
    return del.changes === 1;
  });
  return tx.immediate();
}

/**
 * Load a bounded window of recent conversation messages and prior product references
 * strictly belonging to the authenticated user's conversation.
 */
export function buildBoundedContext(
  userId: string,
  conversationId: string,
  maxMessages = DEFAULT_CONTEXT_WINDOW,
): BoundedContext {
  const db = getDb();
  const conv = db
    .select({ id: schema.aiConversations.id })
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.id, conversationId), eq(schema.aiConversations.userId, userId)))
    .get();
  if (!conv) return { messages: [], priorProducts: [], truncated: false };

  const allNewestFirst = db
    .select()
    .from(schema.aiMessages)
    .where(eq(schema.aiMessages.conversationId, conversationId))
    .orderBy(desc(schema.aiMessages.id))
    .limit(maxMessages + 1)
    .all();

  const truncated = allNewestFirst.length > maxMessages;
  const recent = allNewestFirst.slice(0, maxMessages).reverse();

  // Extract most recent distinct product snapshots from assistant turns in the bounded window.
  const seenVariants = new Set<number>();
  const priorProducts: ProductSnapshot[] = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const m = recent[i];
    if (m.role !== "assistant" || !m.metadata) continue;
    const meta = parseMessageMetadata(m.metadata);
    for (const p of meta.products ?? []) {
      if (seenVariants.has(p.variantId)) continue;
      seenVariants.add(p.variantId);
      priorProducts.push(p);
      if (priorProducts.length >= MAX_PERSISTED_PRODUCTS) break;
    }
    if (priorProducts.length >= MAX_PERSISTED_PRODUCTS) break;
  }

  return {
    messages: recent.map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    })),
    priorProducts,
    truncated,
  };
}

/**
 * Atomically create (if needed) or append a user+assistant turn to a conversation,
 * persisting structured product snapshots and tool execution metadata.
 */
export function appendTurnTransaction(params: {
  userId: string;
  conversationId?: string | null;
  userText: string;
  assistantText: string;
  products?: ProductCard[];
  toolsUsed?: string[];
  toolExecutions?: ToolExecutionRecord[];
  mode?: "llm" | "deterministic_fallback";
  error?: boolean;
}): { conversationId: string; title: string; createdNew: boolean } {
  const sqlite = getSqlite();
  const now = new Date().toISOString();
  const cleanUser = params.userText.trim().slice(0, 2000);
  const cleanAssistant = params.assistantText.trim().slice(0, 4000);

  const snapshots = params.products?.length
    ? sanitizeProductSnapshots(params.products, { sourceTool: params.toolsUsed?.[0] })
    : [];

  const metadata: MessageMetadata = {
    ...(snapshots.length ? { products: snapshots } : {}),
    ...(params.toolsUsed?.length ? { toolsUsed: params.toolsUsed.slice(0, 12) } : {}),
    ...(params.toolExecutions?.length ? { toolExecutions: params.toolExecutions.slice(0, 12) } : {}),
    ...(params.mode ? { mode: params.mode } : {}),
    ...(params.error ? { error: true } : {}),
  };
  const metadataJson = Object.keys(metadata).length > 0 ? JSON.stringify(metadata) : null;

  const tx = sqlite.transaction(() => {
    let convId = params.conversationId?.trim() || "";
    let createdNew = false;
    let title = "";

    if (convId) {
      const owned = sqlite
        .prepare(`SELECT id, title FROM ai_conversations WHERE id = ? AND user_id = ?`)
        .get(convId, params.userId) as { id: string; title: string } | undefined;
      if (!owned) {
        throw new Error("conversation_not_found");
      }
      title = owned.title;
      // Upgrade generic placeholder title on first real user message
      if ((title === "New shopping chat" || title === "Shopping chat") && cleanUser) {
        title = deriveConversationTitle(cleanUser);
      }
    } else {
      convId = `conv-${crypto.randomUUID()}`;
      createdNew = true;
      title = deriveConversationTitle(cleanUser || "Shopping chat");
      sqlite
        .prepare(
          `INSERT INTO ai_conversations (id, user_id, title, created_at, updated_at, last_message_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(convId, params.userId, title, now, now, now);
    }

    if (cleanUser) {
      sqlite
        .prepare(
          `INSERT INTO ai_messages (conversation_id, role, content, metadata, created_at)
           VALUES (?, 'user', ?, NULL, ?)`,
        )
        .run(convId, cleanUser, now);
    }

    sqlite
      .prepare(
        `INSERT INTO ai_messages (conversation_id, role, content, metadata, created_at)
         VALUES (?, 'assistant', ?, ?, ?)`,
      )
      .run(convId, cleanAssistant, metadataJson, now);

    if (!createdNew) {
      sqlite
        .prepare(
          `UPDATE ai_conversations
           SET title = ?, updated_at = ?, last_message_at = ?
           WHERE id = ? AND user_id = ?`,
        )
        .run(title, now, now, convId, params.userId);
    }

    return { conversationId: convId, title, createdNew };
  });

  return tx.immediate();
}
