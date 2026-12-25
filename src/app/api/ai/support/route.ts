import { z } from "zod";
import { aiEnabled } from "@/lib/ai/model";
import { runSupportAgent } from "@/lib/ai/support-agent";
import { currentUser } from "@/lib/auth";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { getOrder } from "@/lib/orders";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`ai-support:${user.id}`, 20, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(
    req,
    z.object({
      orderId: z.number().int().positive(),
      messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).min(1).max(40),
    }),
  );
  if (err) return err;
  const order = await getOrder(user.id, body.orderId);
  if (!order) return fail(404, "Order not found");

  if (!aiEnabled()) {
    return ok({
      reply: `Order #${order.id} status is currently "${order.statusText}". Cancellation is allowed before packing begins. Configure ANTHROPIC_API_KEY to file automated support tickets via chat.`,
      ticketId: null,
      toolsUsed: ["Order status lookup"],
    });
  }

  try {
    return ok(await runSupportAgent(body.messages, user.id, order));
  } catch (e) {
    console.error("support agent failed", e);
    return fail(500, "Support assistant ran into a problem. Please try again.");
  }
}
