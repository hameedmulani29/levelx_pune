import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { getLocation } from "@/lib/catalog";
import { fail, ok, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { findAlternativesForProduct } from "@/lib/recommendations/feedback";

export const runtime = "nodejs";

const QuerySchema = z.object({
  productId: z.coerce.number().int().positive(),
  limit: z.coerce.number().int().min(1).max(10).default(4),
  preferCheaper: z.enum(["0", "1"]).optional(),
});

export async function GET(req: Request) {
  const user = await currentUser().catch(() => null);
  const rlKey = user ? `rec-alt:${user.id}` : `rec-alt:${getClientIp(req)}`;
  const rl = checkRateLimit(rlKey, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const url = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    productId: url.searchParams.get("productId"),
    limit: url.searchParams.get("limit") ?? undefined,
    preferCheaper: url.searchParams.get("preferCheaper") ?? undefined,
  });
  if (!parsed.success) {
    return fail(400, "invalid_query", { issues: parsed.error.issues.map((i) => i.message) });
  }

  const loc = await getLocation().catch(() => null);
  if (!loc?.storeId) {
    return fail(409, "needs_location");
  }

  const result = findAlternativesForProduct(loc.storeId, user?.id ?? null, parsed.data.productId, {
    limit: parsed.data.limit,
    preferCheaper: parsed.data.preferCheaper === "1",
  });
  if (!result) return fail(404, "product_not_found");

  return ok({ storeId: loc.storeId, ...result });
}
