import { revokeCurrentSession } from "@/lib/auth";
import { ok, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const rl = checkRateLimit(`logout:${getClientIp(req)}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  await revokeCurrentSession();
  return ok({ ok: true });
}
