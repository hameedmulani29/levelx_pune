import { z } from "zod";
import { CartLinesSchema, fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { CheckoutError, createPaymentSession } from "@/lib/orders";
import { currentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`checkout-session:${user.id}`, 20, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const [body, err] = await parseBody(
    req,
    z.object({ addressId: z.number().int(), lines: CartLinesSchema.min(1), tip: z.number().min(0).max(3000).optional(), donate: z.boolean().optional() }),
  );
  if (err) return err;
  try {
    return ok(await createPaymentSession(user.id, body.addressId, body.lines, { tip: body.tip, donate: body.donate }));
  } catch (e) {
    if (e instanceof CheckoutError) return fail(409, e.message, { code: e.code, priced: e.extra });
    console.error(e);
    return fail(500, "Checkout failed");
  }
}
