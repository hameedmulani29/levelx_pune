import "server-only";
import { AIMessage, HumanMessage, type BaseMessage } from "@langchain/core/messages";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { getBudgetSummary } from "../budget";
import { getFinancialInsights } from "../finance";
import { priceCartAt } from "../catalog";
import { APP_NAME } from "../config";
import { getDb, schema } from "../db";
import { getAffordablePicks, getRecentlyPurchasedCards, getUserProfileBundle, recommendForGoals } from "../goals";
import { GOAL_BY_ID } from "../goals-config";
import { listOrders } from "../orders";
import { getRestockReminders } from "../replenishment";
import { FeedbackTypeSchema, upsertFeedback } from "../recommendations/feedback";
import { getSmartRestockPredictions } from "../restock";
import type { CartLine, ProductCard } from "../types";
import {
  appendTurnTransaction,
  buildBoundedContext,
  DEFAULT_CONTEXT_WINDOW,
  type ProductSnapshot,
  type ToolExecutionRecord,
} from "./conversations";
import { buildAgentGraph, ctxFrom } from "./graph";
import { aiEnabled, chatModel, isRefusal, textOf } from "./model";
import { fallbackRecipePlan, planRecipe } from "./recipe";
import { findSubstitutes, hybridSearch } from "./search";

export interface ShoppingCtx {
  storeId: number;
  locationLabel: string;
  userId: string | null;
  conversationId?: string | null;
  cart: CartLine[];
  seen: Set<number>;
  cards: Map<number, ProductCard>;
  toolsUsed: string[];
  toolExecutions: ToolExecutionRecord[];
  uiActions: { type: "open_cart" | "open_checkout" }[];
}

const handleOf = (variantId: number) => `v${variantId}`;
const variantOf = (handle: string) => (/^v\d+$/.test(handle) ? Number(handle.slice(1)) : null);

function recordTool(ctx: ShoppingCtx, label: string, status: "ok" | "error" = "ok", summary?: string) {
  if (!ctx.toolsUsed.includes(label)) ctx.toolsUsed.push(label);
  ctx.toolExecutions.push({ name: label, status, summary, at: new Date().toISOString() });
}

async function cartSummary(ctx: ShoppingCtx) {
  const priced = await priceCartAt(ctx.storeId, ctx.cart);
  return {
    lines: priced.bill.lines.map((l) => ({
      handle: handleOf(l.variantId),
      name: l.name,
      unit: l.unit,
      qty: l.qty,
      unit_price: l.unitPrice,
      line_total: l.lineTotal,
    })),
    bill: {
      items_total: priced.bill.itemsTotal,
      delivery_fee: priced.bill.deliveryFee,
      handling_fee: priced.bill.handlingFee,
      small_cart_fee: priced.bill.smallCartFee,
      surge_fee: priced.bill.surgeFee,
      grand_total: priced.bill.grandTotal,
      savings: priced.bill.savings,
    },
    unavailable: priced.dropped.map(handleOf),
  };
}

function buildUserContextSnippet(userId: string | null): string {
  if (!userId) return "User is a guest (not signed in). Recommend generally without assuming goals or dietary restrictions.";
  const bundle = getUserProfileBundle(userId);
  const budget = getBudgetSummary(userId);
  const goalNames = bundle.goals
    .map((g) => (g.goalId === "custom" && g.customLabel ? g.customLabel : GOAL_BY_ID.get(g.goalId)?.label))
    .filter(Boolean);
  const restock = getRestockReminders(userId).filter((r) => r.due).slice(0, 4);

  return [
    `Goals: ${goalNames.length ? goalNames.join(", ") : "not set yet"}`,
    `Diet: ${bundle.preferences.diet}. Allergies to strictly avoid: ${bundle.preferences.allergies.length ? bundle.preferences.allergies.join(", ") : "none provided"}`,
    `Budget (${budget.period}): ₹${budget.budgetAmount} total, ₹${budget.spent} spent, ₹${budget.remaining} remaining`,
    restock.length ? `Due for restock soon: ${restock.map((r) => r.name).join(", ")}` : "Restock reminders: none due",
  ].join("\n");
}

export const shoppingTools = [
  tool(
    async ({ query, limit, max_price }, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      recordTool(ctx, "Searched catalog");
      let cards = await hybridSearch(ctx.storeId, query, limit ?? 6);
      if (max_price != null) cards = cards.filter((c) => c.price <= max_price);
      cards.forEach((c) => {
        ctx.seen.add(c.variantId);
        ctx.cards.set(c.variantId, c);
      });
      return JSON.stringify(
        cards.map((c) => ({
          handle: handleOf(c.variantId),
          name: c.name,
          brand: c.brand,
          unit: c.unit,
          price: c.price,
          mrp: c.mrp,
          in_stock: c.stock > 0,
        })),
      );
    },
    {
      name: "search_products",
      description:
        "Search the live SQLite catalogue of the shopper's current store. Pass short product words. Never invent handles or prices.",
      schema: z.object({
        query: z.string().min(1),
        limit: z.number().int().min(1).max(10).optional(),
        max_price: z.number().optional(),
      }),
    },
  ),
  tool(
    async (_input, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      recordTool(ctx, "Checked cart");
      return JSON.stringify(await cartSummary(ctx));
    },
    {
      name: "get_cart",
      description: "Read the shopper's cart priced by the server.",
      schema: z.object({}),
    },
  ),
  tool(
    async ({ lines }, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      recordTool(ctx, "Updated cart");
      const results: { handle: string; result: string }[] = [];
      const inCart = new Set(ctx.cart.map((l) => l.variantId));
      for (const { handle, quantity } of lines) {
        const variantId = variantOf(handle);
        if (variantId == null || (!ctx.seen.has(variantId) && !inCart.has(variantId))) {
          results.push({ handle, result: "unknown_handle: search first and copy the handle exactly" });
          continue;
        }
        ctx.cart = ctx.cart.filter((l) => l.variantId !== variantId);
        if (quantity > 0) ctx.cart.push({ variantId, qty: quantity });
        results.push({ handle, result: quantity > 0 ? "set" : "removed" });
      }
      const priced = await priceCartAt(ctx.storeId, ctx.cart);
      for (const o of priced.outcomes) {
        const r = results.find((x) => x.handle === handleOf(o.variantId));
        if (o.status === "capped") {
          ctx.cart = ctx.cart.map((l) => (l.variantId === o.variantId ? { ...l, qty: o.grantedQty } : l));
          if (r) r.result = `partially_available: set to ${o.grantedQty}`;
        } else if (o.status === "unavailable") {
          ctx.cart = ctx.cart.filter((l) => l.variantId !== o.variantId);
          if (r) r.result = "unavailable: out of stock at this store";
        }
      }
      ctx.uiActions.push({ type: "open_cart" });
      return JSON.stringify({ results, cart: await cartSummary(ctx) });
    },
    {
      name: "set_cart_items",
      description:
        "ONLY call when the user explicitly confirms or requests adding/updating/removing items. Set ABSOLUTE quantities.",
      schema: z.object({
        lines: z.array(z.object({ handle: z.string(), quantity: z.number().int().min(0).max(20) })).min(1).max(10),
      }),
    },
  ),
  tool(
    async (_input, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      recordTool(ctx, "Cleared cart");
      ctx.cart = [];
      return JSON.stringify({ result: "cart emptied" });
    },
    {
      name: "clear_cart",
      description: "Empty the cart only after the shopper explicitly asks to clear/restart it.",
      schema: z.object({}),
    },
  ),
  tool(
    async ({ handle }, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      recordTool(ctx, "Found alternatives");
      const variantId = variantOf(handle);
      if (variantId == null) return "unknown_handle";
      const subs = await findSubstitutes(ctx.storeId, variantId);
      subs.forEach((s) => {
        ctx.seen.add(s.card.variantId);
        ctx.cards.set(s.card.variantId, s.card);
      });
      return JSON.stringify(
        subs.map((s) => ({
          handle: handleOf(s.card.variantId),
          name: s.card.name,
          unit: s.card.unit,
          price: s.card.price,
          why: s.reason,
        })),
      );
    },
    {
      name: "suggest_substitutes",
      description: "Find in-stock or cheaper alternatives for a product handle.",
      schema: z.object({ handle: z.string() }),
    },
  ),
  tool(
    async ({ dish, servings, diet }, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      recordTool(ctx, "Planned recipe");
      try {
        const plan = await planRecipe(dish, servings, diet ?? "none");
        const found = await Promise.all(
          plan.ingredients.map(async (ing) => {
            const cards = (await hybridSearch(ctx.storeId, ing.search_term, 3)).filter((c) => c.stock > 0);
            cards.forEach((c) => {
              ctx.seen.add(c.variantId);
              ctx.cards.set(c.variantId, c);
            });
            return {
              item: ing.item,
              need: ing.quantity_note,
              pantry_staple: ing.pantry_staple,
              found: cards.length > 0,
              options: cards.slice(0, 2).map((c) => ({
                handle: handleOf(c.variantId),
                name: c.name,
                unit: c.unit,
                price: c.price,
              })),
            };
          }),
        );
        const missing = found.filter((f) => !f.found).map((f) => f.item);
        const estimatedTotal = found
          .filter((f) => !f.pantry_staple && f.options[0])
          .reduce((sum, f) => sum + f.options[0].price, 0);
        return JSON.stringify({
          dish: plan.dish,
          servings: plan.servings,
          tip: plan.tip,
          estimated_total_non_staples: estimatedTotal,
          missing_ingredients: missing,
          ingredients: found,
        });
      } catch (e) {
        return JSON.stringify({ error: (e as Error).message || "Could not plan this recipe." });
      }
    },
    {
      name: "plan_meal",
      description: "Plan ingredients for a dish, match them to live store stock, estimate cost, and list missing items.",
      schema: z.object({ dish: z.string(), servings: z.number().int().min(1).max(30), diet: z.string().optional() }),
    },
  ),
  tool(
    async (_input, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      recordTool(ctx, "Checked orders");
      if (!ctx.userId) return "needs_login";
      const orders = await listOrders(ctx.userId, 5);
      return JSON.stringify(
        orders.map((o) => ({
          order: o.id,
          status: o.status,
          placed_at: o.placedAt,
          total: o.total,
          items: o.items.map((i) => `${i.qty} x ${i.name}`),
        })),
      );
    },
    {
      name: "list_orders",
      description: "The shopper's 5 most recent orders.",
      schema: z.object({}),
    },
  ),
  tool(
    async ({ period }, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      recordTool(ctx, "Analyzed budget");
      if (!ctx.userId) return "needs_login";
      const insights = getFinancialInsights(ctx.userId, { periodOverride: period, storeId: ctx.storeId });
      return JSON.stringify({
        period: insights.period,
        period_label: insights.periodBounds.label,
        budget_amount: insights.budgetAmount,
        committed_spending: insights.committedSpending,
        completed_spending: insights.completedSpending,
        remaining: insights.remaining,
        percent_used: insights.percentUsed,
        highest_category: insights.highestCategory,
        projection: insights.projection,
        comparison: insights.comparison,
        warnings: insights.warnings.map((w) => w.message),
        savings_suggestions: insights.savingsSuggestions.map((s) => s.message),
      });
    },
    {
      name: "get_budget_insights",
      description:
        "Retrieve deterministic budget metrics, committed vs completed spending, category breakdown, spending projection, and savings suggestions from SQLite. Never invent financial numbers.",
      schema: z.object({
        period: z.enum(["weekly", "monthly"]).optional(),
      }),
    },
  ),
  tool(
    async ({ product_id, feedback_type, reason }, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      if (!ctx.userId) return "needs_login";
      try {
        const fb = upsertFeedback(ctx.userId, {
          productId: product_id,
          feedbackType: feedback_type,
          reason: reason ?? null,
        });
        recordTool(ctx, "Saved feedback", "ok", `${feedback_type} on product #${product_id}`);
        return JSON.stringify({ saved: true, feedback_type: fb.feedbackType, product_id: fb.productId });
      } catch (e) {
        recordTool(ctx, "Saved feedback", "error", (e as Error).message);
        return JSON.stringify({ saved: false, error: (e as Error).message });
      }
    },
    {
      name: "submit_recommendation_feedback",
      description:
        "Persist explicit user feedback (e.g., not_interested, too_expensive, irrelevant) on a recommended product ID. Never claim feedback was saved if this returns saved:false.",
      schema: z.object({
        product_id: z.number().int().positive(),
        feedback_type: FeedbackTypeSchema,
        reason: z.string().max(160).optional(),
      }),
    },
  ),
  tool(
    async (_input, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      recordTool(ctx, "Checked restock predictions");
      if (!ctx.userId) return "needs_login";
      const preds = getSmartRestockPredictions(ctx.userId, { storeId: ctx.storeId });
      return JSON.stringify(
        preds.slice(0, 8).map((p) => ({
          name: p.name,
          unit: p.unitLabel,
          status: p.status,
          confidence: p.confidence,
          typical_interval_days: p.typicalIntervalDays,
          days_until_restock: p.daysUntilRestock,
          available: p.available,
          current_price: p.currentPrice,
          explanation: p.explanation,
        })),
      );
    },
    {
      name: "get_restock_predictions",
      description:
        "Retrieve deterministic restock predictions from completed (delivered) purchases with confidence levels, live stock, and prices.",
      schema: z.object({}),
    },
  ),
  tool(
    async (_input, config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      if (ctx.cart.length === 0) return "cart_empty";
      recordTool(ctx, "Opened checkout");
      ctx.uiActions.push({ type: "open_checkout" });
      return "checkout_opened";
    },
    {
      name: "proceed_to_checkout",
      description: "Open checkout once the shopper says the cart is ready.",
      schema: z.object({}),
    },
  ),
];

const SYSTEM = `You are ${APP_NAME}'s Gen Z-friendly, goal-based AI grocery & lifestyle shopping companion in India.
Positioning: "Shop Smarter. Live Better."

Strict rules:
- NEVER invent products, prices, discounts, stock levels, delivery estimates, or nutrition numbers.
- Always call search_products or plan_meal to fetch verified live catalog rows first.
- Respect the user's goals, budget remaining, explicit diet, and allergies.
- NEVER add products to the cart unless the user explicitly confirmed adding them. Recommend first, let them confirm or tap ADD.
- Keep tone fresh, concise, supportive, and zero-guilt. Never body-shame or make medical claims.
- Use plain text with short bullet points; no markdown tables.`;

let graphInstance: ReturnType<typeof buildAgentGraph> | null = null;
const getGraph = () =>
  (graphInstance ??= buildAgentGraph({
    model: chatModel({ effort: "medium", maxTokens: 6000 }),
    tools: shoppingTools,
    systemPrompt: (config) => {
      const ctx = ctxFrom<ShoppingCtx>(config);
      return `${SYSTEM}\n\nLocation: ${ctx.locationLabel}\nCart items: ${ctx.cart.length}\n${buildUserContextSnippet(ctx.userId)}`;
    },
  }));

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

function extractBudgetFromText(text: string): number | null {
  const match = text.replace(/,/g, "").match(/(?:₹|rs\.?|inr|under|budget|have)\s*(\d{2,5})/i);
  if (!match) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) && val >= 50 ? val : null;
}

function pickWithinBudget(cards: ProductCard[], budget: number): { items: ProductCard[]; total: number } {
  const items: ProductCard[] = [];
  let total = 0;
  for (const c of cards) {
    if (total + c.price <= budget) {
      items.push(c);
      total += c.price;
    }
    if (items.length >= 6) break;
  }
  return { items, total: Math.round(total) };
}

/** Load live in-stock ProductCards for previously referenced product variants (never uses stale prices). */
function revalidatePriorProducts(storeId: number, prior: ProductSnapshot[]): ProductCard[] {
  if (prior.length === 0) return [];
  const db = getDb();
  const variantIds = [...new Set(prior.map((p) => p.variantId))];
  const rows = db
    .select({
      productId: schema.products.id,
      variantId: schema.variants.id,
      name: schema.products.name,
      brand: schema.products.brand,
      unit: schema.variants.unitLabel,
      emoji: schema.products.emoji,
      categoryId: schema.products.categoryId,
      price: schema.inventory.price,
      mrp: schema.variants.mrp,
      stock: schema.inventory.stock,
      maxPerOrder: schema.inventory.maxPerOrder,
    })
    .from(schema.inventory)
    .innerJoin(schema.variants, eq(schema.inventory.variantId, schema.variants.id))
    .innerJoin(schema.products, eq(schema.variants.productId, schema.products.id))
    .where(and(eq(schema.inventory.storeId, storeId), inArray(schema.inventory.variantId, variantIds)))
    .all();

  return rows
    .filter((r) => r.stock > 0 && r.price > 0)
    .map((r) => ({ ...r, price: Number(r.price), mrp: Number(r.mrp) }));
}

/**
 * Deterministic SQLite-grounded assistant used when ANTHROPIC_API_KEY is absent or the LLM fails.
 * Zero invented products, prices, or nutrition claims.
 */
async function runDeterministicAssistant(
  history: ChatTurn[],
  ctx: Omit<ShoppingCtx, "seen" | "cards" | "toolsUsed" | "toolExecutions" | "uiActions">,
  priorProducts: ProductSnapshot[] = [],
) {
  const last = (history[history.length - 1]?.content ?? "").trim();
  const lower = last.toLowerCase();
  const budgetReq = extractBudgetFromText(last);
  const bundle = ctx.userId ? getUserProfileBundle(ctx.userId) : null;
  const budgetSummary = ctx.userId ? getBudgetSummary(ctx.userId) : null;
  const maxBudget = budgetReq ?? (budgetSummary && budgetSummary.remaining > 0 ? Math.min(budgetSummary.remaining, 1000) : 500);
  const toolsUsed: string[] = [];
  const toolExecutions: ToolExecutionRecord[] = [];
  const addTool = (name: string, status: "ok" | "error" = "ok", summary?: string) => {
    if (!toolsUsed.includes(name)) toolsUsed.push(name);
    toolExecutions.push({ name, status, summary, at: new Date().toISOString() });
  };

  // -1. Follow-up comparison against previously recommended products in this conversation
  if (
    priorProducts.length > 0 &&
    /which (?:one |ones )?(?:is |are )?cheaper|cheapest (?:one|option|of those|from those)|lowest price|compare (?:them|those|these)/.test(lower)
  ) {
    addTool("Compared prior picks", "ok", `Revalidated ${priorProducts.length} prior product(s) against live stock`);
    const live = revalidatePriorProducts(ctx.storeId, priorProducts).sort((a, b) => a.price - b.price);
    if (live.length === 0) {
      return {
        reply: "None of the previously recommended items are currently in stock at your selected store. Ask me for fresh suggestions!",
        cart: ctx.cart,
        products: [],
        toolsUsed,
        toolExecutions,
        uiActions: [],
      };
    }
    const cheapest = live[0];
    const lines = live.slice(0, 5).map((c) => `• ${c.name} (${c.unit}) — ₹${c.price} live`);
    return {
      reply: `Out of the previously recommended in-stock items, ${cheapest.name} (${cheapest.unit}) is the lowest-priced option right now at ₹${cheapest.price}:\n${lines.join("\n")}\n\nPrices reflect live store inventory.`,
      cart: ctx.cart,
      products: live.slice(0, 5),
      toolsUsed,
      toolExecutions,
      uiActions: [],
    };
  }

  // 0. Deterministic budget & financial insights Q&A
  const asksBudgetQuestion =
    /how much (have i|did i) spen[dt]|where does (most of )?my money go|exceed my budget|over budget|spend for the rest|category increased|reduce my grocery|spending trend|budget status/.test(
      lower,
    );
  if (asksBudgetQuestion) {
    addTool("Analyzed budget", "ok", "Computed deterministic financial insights from SQLite");
    if (!ctx.userId) {
      return {
        reply: "Please sign in so I can check your personal budget, committed orders, and spending trends.",
        cart: ctx.cart,
        products: [],
        toolsUsed,
        toolExecutions,
        uiActions: [],
      };
    }
    const periodOverride = lower.includes("this week") || lower.includes("week") ? "weekly" : lower.includes("this month") || lower.includes("month") ? "monthly" : undefined;
    const fin = getFinancialInsights(ctx.userId, { periodOverride, storeId: ctx.storeId });
    const lines: string[] = [
      `For ${fin.periodBounds.label} (${fin.period} budget: ₹${Math.round(fin.budgetAmount).toLocaleString("en-IN")}):`,
      `• Committed spending: ₹${Math.round(fin.committedSpending).toLocaleString("en-IN")} (${fin.percentUsed}% used; ₹${Math.round(fin.completedSpending).toLocaleString("en-IN")} delivered, ₹${Math.round(fin.inProgressSpending).toLocaleString("en-IN")} in progress).`,
      fin.remaining >= 0
        ? `• Remaining budget: ₹${Math.round(fin.remaining).toLocaleString("en-IN")} (${fin.periodBounds.daysRemaining} day${fin.periodBounds.daysRemaining === 1 ? "" : "s"} left).`
        : `• Over budget by ₹${Math.round(Math.abs(fin.remaining)).toLocaleString("en-IN")}.`,
    ];
    if (fin.highestCategory) {
      lines.push(`• Highest category: ${fin.highestCategory.category} at ₹${Math.round(fin.highestCategory.amount).toLocaleString("en-IN")} (${fin.highestCategory.sharePct}% of item spend).`);
    }
    if (fin.projection.available && fin.projection.projectedTotal != null) {
      lines.push(
        `• Estimated pace: ₹${Math.round(fin.projection.dailyAverage)}/day → projected ${fin.period} total ₹${Math.round(fin.projection.projectedTotal).toLocaleString("en-IN")} (${fin.projection.likelyToExceed ? "may exceed budget" : "within budget"}).`,
      );
    }
    if (fin.comparison.available && fin.comparison.deltaAmount != null) {
      const rising = fin.categorySpend.filter((c) => c.isRising && c.deltaAmount != null).sort((a, b) => (b.deltaAmount ?? 0) - (a.deltaAmount ?? 0))[0];
      if (rising && rising.deltaAmount != null) {
        lines.push(`• Biggest category rise: ${rising.category} (+₹${Math.round(rising.deltaAmount)} vs. ${fin.comparison.previousEquivalentLabel}).`);
      }
    }
    if (fin.savingsSuggestions[0]) {
      lines.push(`• Tip: ${fin.savingsSuggestions[0].message}`);
    }
    lines.push("Note: Cancelled orders and unchecked-out cart items are excluded.");
    return {
      reply: lines.join("\n"),
      cart: ctx.cart,
      products: [],
      toolsUsed,
      toolExecutions,
      uiActions: [],
    };
  }

  // 0b. Deterministic restock intelligence Q&A
  if (/need to buy soon|restock|running low|overdue|why is zuno suggesting/.test(lower)) {
    addTool("Checked restock predictions", "ok", "Computed from completed (delivered) orders");
    if (!ctx.userId) {
      return {
        reply: "Please sign in so I can check your completed purchase history and restock predictions.",
        cart: ctx.cart,
        products: [],
        toolsUsed,
        toolExecutions,
        uiActions: [],
      };
    }
    const preds = getSmartRestockPredictions(ctx.userId, { storeId: ctx.storeId });
    const actionable = preds.filter((p) => p.status === "overdue" || p.status === "due_soon");
    if (preds.length === 0) {
      return {
        reply: "You don't have any completed orders yet for restock predictions. Once orders are delivered, I'll track your purchasing intervals honestly.",
        cart: ctx.cart,
        products: [],
        toolsUsed,
        toolExecutions,
        uiActions: [],
      };
    }
    const list = (actionable.length > 0 ? actionable : preds).slice(0, 5);
    const lines = list.map((p) => `• ${p.name} (${p.unitLabel}) — ${p.status.replace("_", " ")} [${p.confidence} confidence]: ${p.explanation}`);
    return {
      reply: `${actionable.length > 0 ? "Here are items that may need replenishing soon" : "No items are currently overdue or due soon. Here's your current restock status"}:\n${lines.join("\n")}`,
      cart: ctx.cart,
      products: [],
      toolsUsed,
      toolExecutions,
      uiActions: [],
    };
  }

  // 1. Cheaper alternatives for current basket
  if (lower.includes("cheaper") || lower.includes("alternative") || lower.includes("substitute")) {
    addTool("Checked cheaper alternatives", "ok");
    if (ctx.cart.length === 0) {
      const picks = getAffordablePicks(ctx.storeId, 80, 5, bundle ?? undefined);
      return {
        reply: "Your basket is empty right now. Here are some budget-friendly in-stock picks under ₹80 from your nearest store:",
        cart: ctx.cart,
        products: picks,
        toolsUsed,
        toolExecutions,
        uiActions: [],
      };
    }
    const first = ctx.cart[0];
    const subs = await findSubstitutes(ctx.storeId, first.variantId);
    return {
      reply: subs.length
        ? `Here are in-stock alternatives from your store for items in your basket. Tap ADD only on the ones you want to swap in:`
        : "I couldn't find a direct lower-priced substitute in stock right now.",
      cart: ctx.cart,
      products: subs.map((s) => s.card),
      toolsUsed,
      toolExecutions,
      uiActions: [],
    };
  }

  // 2. What can I cook / recipe planning
  if (lower.includes("cook") || lower.includes("make with") || lower.includes("recipe") || lower.includes("paneer")) {
    addTool("Planned recipe", "ok");
    const recipe = fallbackRecipePlan(lower.includes("dal") ? "dal tadka" : lower.includes("poha") ? "poha" : "paneer butter masala", 2);
    const recent = ctx.userId ? getRecentlyPurchasedCards(ctx.userId, ctx.storeId, 5) : [];
    if (lower.includes("already purchased") && recent.length > 0) {
      return {
        reply: `Based on your recent purchases (${recent.map((r) => r.name).join(", ")}), you have solid staples for a quick bowl, dal-rice, or stir-fry. Here are those items if you want to restock:`,
        cart: ctx.cart,
        products: recent,
        toolsUsed,
        toolExecutions,
        uiActions: [],
      };
    }
    if (recipe) {
      const matched: ProductCard[] = [];
      const missing: string[] = [];
      for (const ing of recipe.ingredients.filter((i) => !i.pantry_staple)) {
        const hits = (await hybridSearch(ctx.storeId, ing.search_term, 2)).filter((c) => c.stock > 0);
        if (hits[0]) matched.push(hits[0]);
        else missing.push(ing.item);
      }
      const total = matched.reduce((sum, m) => sum + m.price, 0);
      return {
        reply:
          `${recipe.dish} (for ${recipe.servings}): estimated ₹${total} for available ingredients.\n` +
          `Tip: ${recipe.tip}` +
          (missing.length ? `\nCurrently not found in stock: ${missing.join(", ")}.` : ""),
        cart: ctx.cart,
        products: matched.slice(0, 6),
        toolsUsed,
        toolExecutions,
        uiActions: [],
      };
    }
  }

  // 3. Goal / muscle / student / budget grocery basket
  if (
    budgetReq ||
    lower.includes("muscle") ||
    lower.includes("protein") ||
    lower.includes("student") ||
    lower.includes("healthy") ||
    lower.includes("weekly") ||
    lower.includes("goal") ||
    lower.includes("breakfast")
  ) {
    addTool("Goal & budget filter", "ok", `Target ₹${maxBudget}`);
    const goalBundle = bundle ?? {
      goals: [
        ...(lower.includes("muscle") || lower.includes("protein") ? [{ goalId: "build_muscle", customLabel: null }] : []),
        ...(lower.includes("student") || budgetReq ? [{ goalId: "busy_student", customLabel: null }] : []),
        ...(lower.includes("healthy") || lower.includes("breakfast") ? [{ goalId: "eat_healthier", customLabel: null }] : []),
        { goalId: "save_money", customLabel: null },
      ],
      preferences: { diet: "none" as const, allergies: [], preferredCategories: [], shoppingFrequency: "weekly" as const, onboardingCompleted: false },
    };
    const recs = recommendForGoals(ctx.storeId, goalBundle, { maxPrice: Math.min(250, maxBudget), limit: 12 });
    const chosen = pickWithinBudget(
      recs.map((r) => r.card),
      maxBudget,
    );
    const lines = chosen.items.map((c) => `• ${c.name} (${c.unit}) — ₹${c.price}`).join("\n");
    return {
      reply: chosen.items.length
        ? `Built a budget-aware list from live store stock (target ₹${maxBudget}, estimated total ₹${chosen.total}):\n${lines}\n\nTap ADD on any items you want to put in your basket.`
        : "I couldn't find enough in-stock matches under that budget. Try increasing the amount or checking another category.",
      cart: ctx.cart,
      products: chosen.items,
      toolsUsed,
      toolExecutions,
      uiActions: [],
    };
  }

  // 4. Default FTS5 live catalog search
  const hits = (await hybridSearch(ctx.storeId, last, 6)).filter((c) => c.stock > 0);
  addTool("Searched catalog", "ok", `${hits.length} in-stock match(es)`);
  return {
    reply: hits.length
      ? `Found ${hits.length} in-stock match${hits.length === 1 ? "" : "es"} from your nearest store. Tap ADD to include anything in your basket:`
      : "No exact matches in stock right now. Try asking for groceries under ₹500, protein staples, or a product like milk, oats, or paneer.",
    cart: ctx.cart,
    products: hits,
    toolsUsed,
    toolExecutions,
    uiActions: [],
  };
}

export async function runShoppingAgent(
  history: ChatTurn[],
  ctx: Omit<ShoppingCtx, "seen" | "cards" | "toolsUsed" | "toolExecutions" | "uiActions">,
) {
  const userMessage = history[history.length - 1]?.content ?? "";

  // Reconstruct bounded conversation context from DB when authenticated & continuing a conversation.
  let priorProducts: ProductSnapshot[] = [];
  let effectiveHistory = history.slice(-DEFAULT_CONTEXT_WINDOW);

  if (ctx.userId && ctx.conversationId) {
    const bounded = buildBoundedContext(ctx.userId, ctx.conversationId, DEFAULT_CONTEXT_WINDOW);
    if (bounded.messages.length === 0) {
      // Check if conversation actually exists & is owned by this user
      const owned = getDb()
        .select({ id: schema.aiConversations.id })
        .from(schema.aiConversations)
        .where(and(eq(schema.aiConversations.id, ctx.conversationId), eq(schema.aiConversations.userId, ctx.userId)))
        .get();
      if (!owned) throw new Error("conversation_not_found");
    } else {
      priorProducts = bounded.priorProducts;
      effectiveHistory = [...bounded.messages, { role: "user" as const, content: userMessage }].slice(-DEFAULT_CONTEXT_WINDOW);
    }
  }

  const persistIfSignedIn = (payload: {
    reply: string;
    products: ProductCard[];
    toolsUsed: string[];
    toolExecutions: ToolExecutionRecord[];
    mode: "llm" | "deterministic_fallback";
    error?: boolean;
  }) => {
    if (!ctx.userId) return { conversationId: null as string | null, title: null as string | null };
    const saved = appendTurnTransaction({
      userId: ctx.userId,
      conversationId: ctx.conversationId ?? null,
      userText: userMessage,
      assistantText: payload.reply,
      products: payload.products,
      toolsUsed: payload.toolsUsed,
      toolExecutions: payload.toolExecutions,
      mode: payload.mode,
      error: payload.error,
    });
    return { conversationId: saved.conversationId, title: saved.title };
  };

  if (!aiEnabled()) {
    const res = await runDeterministicAssistant(effectiveHistory, ctx, priorProducts);
    const saved = persistIfSignedIn({
      reply: res.reply,
      products: res.products,
      toolsUsed: res.toolsUsed,
      toolExecutions: res.toolExecutions,
      mode: "deterministic_fallback",
    });
    return { ...res, mode: "deterministic_fallback" as const, ...saved };
  }

  try {
    const fullCtx: ShoppingCtx = {
      ...ctx,
      seen: new Set(),
      cards: new Map(),
      toolsUsed: [],
      toolExecutions: [],
      uiActions: [],
    };
    const messages: BaseMessage[] = effectiveHistory.map((t) =>
      t.role === "user" ? new HumanMessage(t.content) : new AIMessage(t.content),
    );
    const result = await getGraph().invoke({ messages }, { configurable: { ctx: fullCtx }, recursionLimit: 16 });
    const last = result.messages[result.messages.length - 1];
    const reply = isRefusal(last) ? "Sorry, I can't help with that request." : textOf(last) || "Done.";
    const products = [...fullCtx.cards.values()].filter((c) => c.stock > 0).slice(0, 6);
    const saved = persistIfSignedIn({
      reply,
      products,
      toolsUsed: fullCtx.toolsUsed,
      toolExecutions: fullCtx.toolExecutions,
      mode: "llm",
    });
    return {
      reply,
      cart: fullCtx.cart,
      products,
      toolsUsed: fullCtx.toolsUsed,
      toolExecutions: fullCtx.toolExecutions,
      mode: "llm" as const,
      uiActions: [...new Map(fullCtx.uiActions.map((a) => [a.type, a])).values()],
      ...saved,
    };
  } catch (e) {
    console.error("LLM shopping agent unavailable, using deterministic fallback:", (e as Error).message);
    const res = await runDeterministicAssistant(effectiveHistory, ctx, priorProducts);
    const toolExecutions: ToolExecutionRecord[] = [
      { name: "LLM provider", status: "error", summary: "Unavailable — fell back to deterministic engine", at: new Date().toISOString() },
      ...res.toolExecutions,
    ];
    const saved = persistIfSignedIn({
      reply: res.reply,
      products: res.products,
      toolsUsed: res.toolsUsed,
      toolExecutions,
      mode: "deterministic_fallback",
    });
    return { ...res, toolExecutions, mode: "deterministic_fallback" as const, ...saved };
  }
}

import { and, eq, inArray } from "drizzle-orm";
