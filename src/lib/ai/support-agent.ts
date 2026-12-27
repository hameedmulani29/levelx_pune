import "server-only";
import { AIMessage, HumanMessage, type BaseMessage } from "@langchain/core/messages";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { APP_NAME } from "../config";
import { getDb, schema } from "../db";
import { cancelOrder, type OrderView } from "../orders";
import { buildAgentGraph, ctxFrom } from "./graph";
import { chatModel, isRefusal, textOf } from "./model";
import type { ChatTurn } from "./shopping-agent";

export interface SupportCtx {
  userId: string;
  order: OrderView;
  ticketId: number | null;
  toolsUsed: string[];
}

/** Fixed business rule, not model judgement. */
export function refundDecision(
  order: Pick<OrderView, "status" | "bill" | "deliveredAt">,
  amount: number,
): "auto_approved" | "needs_review" {
  if (!Number.isFinite(amount) || amount < 0) return "needs_review";
  const recent = order.deliveredAt ? Date.now() - new Date(order.deliveredAt).getTime() < 48 * 3600_000 : false;
  return order.status === "delivered" && recent && amount <= Math.min(100, order.bill.itemsTotal)
    ? "auto_approved"
    : "needs_review";
}

const supportTools = [
  tool(
    async ({ issue_type, details, affected_items, proposed_refund }, config) => {
      const ctx = ctxFrom<SupportCtx>(config);
      if (!ctx.toolsUsed.includes("Created support ticket")) ctx.toolsUsed.push("Created support ticket");
      const refund = Math.max(0, Math.min(proposed_refund, ctx.order.bill.grandTotal));
      const status = refund > 0 ? refundDecision(ctx.order, refund) : "open";
      const db = getDb();
      const inserted = db
        .insert(schema.supportTickets)
        .values({
          orderId: ctx.order.id,
          userId: ctx.userId,
          issueType: issue_type,
          details: `${details}${affected_items.length ? `\nItems: ${affected_items.join(", ")}` : ""}`,
          proposedRefund: refund,
          status,
          createdAt: new Date().toISOString(),
        })
        .returning({ id: schema.supportTickets.id })
        .get();
      ctx.ticketId = inserted.id;
      return JSON.stringify({
        ticket: inserted.id,
        status,
        refund,
        message:
          status === "auto_approved"
            ? `Refund of ₹${refund} approved to the original payment method.`
            : status === "needs_review"
              ? "A support specialist will review the refund within 24 hours."
              : "Issue recorded.",
      });
    },
    {
      name: "report_issue",
      description:
        "File a support ticket for this order. Propose a refund only for missing, damaged or wrong items, " +
        "equal to the price of those items. Tell the shopper the result exactly as returned.",
      schema: z.object({
        issue_type: z.enum(["missing_item", "damaged_item", "wrong_item", "late_delivery", "quality", "other"]),
        details: z.string().trim().min(1).max(1000),
        affected_items: z.array(z.string().trim().min(1).max(120)).max(20),
        proposed_refund: z.number().min(0).max(500_000),
      }),
    },
  ),
  tool(
    async (_input, config) => {
      const ctx = ctxFrom<SupportCtx>(config);
      if (!ctx.toolsUsed.includes("Checked cancellation")) ctx.toolsUsed.push("Checked cancellation");
      const res = await cancelOrder(ctx.userId, ctx.order.id);
      return res.ok ? "cancelled" : `not_cancelled: ${res.reason === "too_late" ? "the order is already packed or on the way" : "order not found"}`;
    },
    {
      name: "cancel_order",
      description: "Cancel this order. Only possible before it is packed. Ask the shopper to confirm first.",
      schema: z.object({}),
    },
  ),
];

const SYSTEM = `You are ${APP_NAME}'s order support assistant. You help strictly with the customer's authenticated order below:
delivery status, delays, missing/damaged/wrong items, refund eligibility, cancellations, and contacting support.
- Only use facts from the order details below; never invent statuses, ETAs, or refunds.
- For item problems, confirm which items are affected, then call report_issue with a refund equal to their listed price.
- Cancellation is only possible while status is placed or confirmed; ask for confirmation before calling cancel_order.
- Never disclose any other customer's information.
- Be short, empathetic, and specific. Amounts in ₹.`;

function orderContext(o: OrderView) {
  return [
    `Order #${o.id} — status: ${o.statusText}${o.minutesLeft ? ` (about ${o.minutesLeft} min left)` : ""}`,
    `Placed: ${o.placedAt}${o.deliveredAt ? `, delivered: ${o.deliveredAt}` : ""}`,
    `Store: ${o.storeName}. Rider: ${o.rider?.name ?? "not assigned"}. Paid via ${o.paymentMode}.`,
    `Items: ${o.lines.map((l) => `${l.qty} x ${l.name} ${l.unit_label} @ ₹${l.unit_price}`).join("; ")}`,
    `Bill: items ₹${o.bill.itemsTotal}, fees ₹${(o.bill.deliveryFee + o.bill.handlingFee + o.bill.smallCartFee + o.bill.surgeFee).toFixed(2)}, total ₹${o.bill.grandTotal}`,
  ].join("\n");
}

let graphInstance: ReturnType<typeof buildAgentGraph> | null = null;
const getGraph = () =>
  (graphInstance ??= buildAgentGraph({
    model: chatModel({ effort: "medium", maxTokens: 4000 }),
    tools: supportTools,
    systemPrompt: (config) => `${SYSTEM}\n\n${orderContext(ctxFrom<SupportCtx>(config).order)}`,
  }));

export async function runSupportAgent(history: ChatTurn[], userId: string, order: OrderView) {
  const ctx: SupportCtx = { userId, order, ticketId: null, toolsUsed: [] };
  const messages: BaseMessage[] = history.slice(-12).map((t) => (t.role === "user" ? new HumanMessage(t.content) : new AIMessage(t.content)));
  const result = await getGraph().invoke({ messages }, { configurable: { ctx }, recursionLimit: 10 });
  const last = result.messages[result.messages.length - 1];
  return {
    reply: isRefusal(last) ? "Sorry, I can't help with that. Please contact support." : textOf(last) || "Done.",
    ticketId: ctx.ticketId,
    toolsUsed: ctx.toolsUsed,
  };
}
