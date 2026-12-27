import { z } from "zod";
import { getLocation, priceCartAt } from "@/lib/catalog";
import { CartLinesSchema, fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const rl = checkRateLimit(`cart-price:${getClientIp(req)}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(req, z.object({ lines: CartLinesSchema, tip: z.number().min(0).max(3000).optional(), donate: z.boolean().optional() }));
  if (err) return err;
  const loc = await getLocation();
  if (!loc?.storeId) return fail(409, "needs_location");
  return ok(await priceCartAt(loc.storeId, body.lines, { tip: body.tip, donate: body.donate }));
}
