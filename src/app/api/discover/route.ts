import { currentUser } from "@/lib/auth";
import { getLocation } from "@/lib/catalog";
import { getAffordablePicks, getUserProfileBundle } from "@/lib/goals";
import { fail, ok, tooManyRequests } from "@/lib/http";
import { homeLayout } from "@/lib/layouts";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Read-only product discovery payload backed strictly by the live SQLite store catalog. */
export async function GET(req: Request) {
  const user = await currentUser().catch(() => null);
  const rl = checkRateLimit(user ? `discover:${user.id}` : `discover:anon:${getClientIp(req)}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const loc = await getLocation();
  if (!loc?.storeId) return fail(409, "needs_location");

  const profile = user ? getUserProfileBundle(user.id) : undefined;
  const layout = await homeLayout(loc.storeId, loc.etaMinutes);

  const categoryBlock = layout.blocks.find((b) => b.type === "category_grid");
  const categories = categoryBlock && categoryBlock.type === "category_grid" ? categoryBlock.data.items : [];
  const rails = layout.blocks
    .filter((b) => b.type === "product_rail")
    .slice(0, 3)
    .map((b) => (b.type === "product_rail" ? b.data : null))
    .filter((d): d is NonNullable<typeof d> => d !== null);

  const affordable = getAffordablePicks(loc.storeId, 99, 10, profile);

  return ok({
    categories,
    affordable,
    rails,
  });
}
