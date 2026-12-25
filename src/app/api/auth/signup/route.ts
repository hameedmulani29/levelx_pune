import { z } from "zod";
import { createSessionRecord, createUserRecord, findUserByEmail, setSessionCookie } from "@/lib/auth";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`signup:${ip}`, 10, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(
    req,
    z.object({
      email: z.string().email().max(200),
      password: z.string().min(8, "Password must be at least 8 characters").max(128),
      name: z.string().trim().min(1).max(80).optional(),
    }),
  );
  if (err) return err;

  if (findUserByEmail(body.email)) {
    return fail(409, "An account with this email already exists. Try logging in.");
  }

  const user = createUserRecord(body);
  const { token, expiresAt } = createSessionRecord(user.id);
  await setSessionCookie(token, expiresAt);
  return ok({ user, needsOnboarding: true }, { status: 201 });
}
