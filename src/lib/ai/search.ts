import "server-only";
import { eq } from "drizzle-orm";
import { keywordSearch } from "../catalog";
import { getDb, schema } from "../db";
import type { ProductCard } from "../types";
import { parseShoppingQuery, pickSubstitutes } from "./chains";
import { aiEnabled } from "./model";

/**
 * SQLite FTS5 catalog search (replaces pgvector + Supabase hybrid RPC for MVP).
 * Zero vector infrastructure overhead; always returns real in-store rows.
 */
export async function hybridSearch(storeId: number, term: string, limit = 12): Promise<ProductCard[]> {
  const { cards } = await keywordSearch(storeId, term, 0, limit);
  if (cards.length > 0) return cards;
  // Split multi-word query and match any word with FTS5
  const words = term
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 4);
  const seen = new Map<number, ProductCard>();
  for (const w of words) {
    const res = await keywordSearch(storeId, w, 0, Math.ceil(limit / 2));
    for (const c of res.cards) {
      if (!seen.has(c.productId)) seen.set(c.productId, c);
    }
    if (seen.size >= limit) break;
  }
  return [...seen.values()].slice(0, limit);
}

export interface AiSearchResult {
  mode: "keyword" | "ai";
  answer: string | null;
  groups: { term: string; products: ProductCard[] }[];
}

export async function aiSearch(storeId: number, query: string): Promise<AiSearchResult> {
  const words = query.trim().split(/\s+/).length;
  if (!aiEnabled() || words <= 2) {
    const { cards } = await keywordSearch(storeId, query);
    const products = cards.length ? cards : await hybridSearch(storeId, query, 24);
    return { mode: "keyword", answer: null, groups: [{ term: query, products }] };
  }
  try {
    const parsed = await parseShoppingQuery(query);
    if (parsed.is_simple || parsed.search_terms.length === 0) {
      return { mode: "keyword", answer: null, groups: [{ term: query, products: await hybridSearch(storeId, query, 24) }] };
    }
    const groups = await Promise.all(
      parsed.search_terms.slice(0, 8).map(async (term) => {
        let products = await hybridSearch(storeId, term, 6);
        if (parsed.max_price != null) products = products.filter((p) => p.price <= parsed.max_price!);
        return { term, products: products.filter((p) => p.stock > 0).slice(0, 6) };
      }),
    );
    return { mode: "ai", answer: parsed.answer, groups: groups.filter((g) => g.products.length > 0) };
  } catch (e) {
    console.error("AI search failed, falling back to FTS5 search:", e);
    return { mode: "keyword", answer: null, groups: [{ term: query, products: await hybridSearch(storeId, query, 24) }] };
  }
}

export async function findSubstitutes(storeId: number, variantId: number) {
  const db = getDb();
  const row = db
    .select({
      variantId: schema.variants.id,
      unitLabel: schema.variants.unitLabel,
      productId: schema.products.id,
      name: schema.products.name,
      brand: schema.products.brand,
      categoryId: schema.products.categoryId,
    })
    .from(schema.variants)
    .innerJoin(schema.products, eq(schema.variants.productId, schema.products.id))
    .where(eq(schema.variants.id, variantId))
    .get();
  if (!row) return [];

  const candidates = (await hybridSearch(storeId, row.name, 12)).filter((c) => c.productId !== row.productId && c.stock > 0);
  if (candidates.length === 0) return [];
  if (!aiEnabled()) {
    return candidates.slice(0, 3).map((c) => ({
      card: c,
      reason: c.categoryId === row.categoryId ? "Same category · in stock" : "Similar alternative",
    }));
  }
  try {
    const picks = await pickSubstitutes(`${row.name} (${row.brand}, ${row.unitLabel})`, candidates);
    const byId = new Map(candidates.map((c) => [c.variantId, c]));
    return picks.map((pk) => ({ card: byId.get(pk.variant_id)!, reason: pk.reason }));
  } catch {
    return candidates.slice(0, 3).map((c) => ({ card: c, reason: "Similar alternative" }));
  }
}
