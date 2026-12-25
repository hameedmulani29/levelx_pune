import { z } from "zod";
import { findSubstitutes } from "@/lib/ai/search";
import { getLocation } from "@/lib/catalog";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const rl = checkRateLimit(`ai-substitutes:${getClientIp(req)}`, 40, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const [body, err] = await parseBody(req, z.object({ variantId: z.number().int().positive() }));
  if (err) return err;
  const loc = await getLocation();
  if (!loc?.storeId) return fail(409, "needs_location");
  return ok({ substitutes: await findSubstitutes(loc.storeId, body.variantId) });
}
