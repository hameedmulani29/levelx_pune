import { currentUser } from "@/lib/auth";
import { fail, ok, tooManyRequests } from "@/lib/http";
import { markAllNotificationsRead } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST() {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`notif-readall:${user.id}`, 20, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const updatedCount = markAllNotificationsRead(user.id);
  return ok({ ok: true, updatedCount });
}
