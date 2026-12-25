import { z } from "zod";
import { createSessionRecord, findUserByEmail, setSessionCookie, verifyPassword } from "@/lib/auth";
import { getUserProfileBundle } from "@/lib/goals";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 15, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(
    req,
    z.object({
      email: z.string().email().max(200),
      password: z.string().min(1).max(128),
    }),
  );
  if (err) return err;

  const user = findUserByEmail(body.email);
  if (!user || !verifyPassword(body.password, user.passwordHash)) {
    return fail(401, "Invalid email or password.");
  }

  const { token, expiresAt } = createSessionRecord(user.id);
  await setSessionCookie(token, expiresAt);
  const profile = getUserProfileBundle(user.id);
  return ok({
    user: { id: user.id, email: user.email, name: user.name, phone: user.phone },
    needsOnboarding: !profile.preferences.onboardingCompleted,
  });
}
