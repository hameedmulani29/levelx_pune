import { currentUser } from "@/lib/auth";
import { getLocation } from "@/lib/catalog";
import { fail, ok, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { getRestockReminders } from "@/lib/replenishment";
import { getSmartRestockPredictions } from "@/lib/restock";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`restock-read:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const includeAll = new URL(req.url).searchParams.get("all") === "1";
  const loc = await getLocation().catch(() => null);

  return ok({
    storeId: loc?.storeId ?? null,
    predictions: getSmartRestockPredictions(user.id, {
      storeId: loc?.storeId ?? null,
      includeAll,
    }),
    reminders: getRestockReminders(user.id, { includeAll }),
  });
}
