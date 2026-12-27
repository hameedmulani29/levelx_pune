import { currentUser } from "@/lib/auth";
import { ok, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const rl = checkRateLimit(`auth-me:${getClientIp(req)}`, 120, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const user = await currentUser();
  return ok({ user });
}
