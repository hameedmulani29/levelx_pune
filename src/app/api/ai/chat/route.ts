import { z } from "zod";
import { runShoppingAgent } from "@/lib/ai/shopping-agent";
import { currentUser } from "@/lib/auth";
import { getLocation } from "@/lib/catalog";
import { CartLinesSchema, fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 120;

const TurnSchema = z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) });

export async function POST(req: Request) {
  const user = await currentUser();
  const ip = getClientIp(req);
  const rl = checkRateLimit(`ai-chat:${user?.id ?? ip}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(
    req,
    z.object({
      conversationId: z.string().min(1).max(100).nullable().optional(),
      messages: z.array(TurnSchema).min(1).max(40),
      cart: CartLinesSchema,
    }),
  );
  if (err) return err;

  const loc = await getLocation();
  if (!loc?.storeId) return fail(409, "needs_location");

  try {
    const res = await runShoppingAgent(body.messages, {
      storeId: loc.storeId,
      locationLabel: loc.label,
      userId: user?.id ?? null,
      cart: body.cart,
      conversationId: body.conversationId ?? null,
    });
    return ok(res);
  } catch (e) {
    if ((e as Error).message === "conversation_not_found") {
      return fail(404, "conversation_not_found");
    }
    console.error("shopping agent failed", e);
    return fail(500, "The assistant ran into a problem. Please try again.");
  }
}
