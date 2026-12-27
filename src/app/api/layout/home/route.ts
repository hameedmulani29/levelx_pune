import { getLocation } from "@/lib/catalog";
import { fail, ok, tooManyRequests } from "@/lib/http";
import { homeLayout } from "@/lib/layouts";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const rl = checkRateLimit(`layout-home:${getClientIp(req)}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const loc = await getLocation();
  if (!loc?.storeId) return fail(409, "needs_location");
  return ok(await homeLayout(loc.storeId, loc.etaMinutes));
}
