import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { getNotificationPreferences, saveNotificationPreferences } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import { isValidTimeZone } from "@/lib/timezone";

export const runtime = "nodejs";

export async function GET() {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`notif-prefs-read:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  return ok({ preferences: getNotificationPreferences(user.id) });
}

const UpdatePrefsSchema = z.object({
  restockEnabled: z.boolean().optional(),
  ordersEnabled: z.boolean().optional(),
  budgetEnabled: z.boolean().optional(),
  systemEnabled: z.boolean().optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
});

export async function PUT(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`notif-prefs-write:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(req, UpdatePrefsSchema);
  if (err) return err;

  if (body.timezone !== undefined && !isValidTimeZone(body.timezone)) {
    return fail(400, "invalid_timezone");
  }

  const preferences = saveNotificationPreferences(user.id, body);
  return ok({ preferences });
}
