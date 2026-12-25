import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { dismissNotification, markNotificationRead } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`notif-mutate:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return fail(400, "invalid_notification_id");

  const [body, err] = await parseBody(
    req,
    z.object({
      read: z.boolean().optional(),
      dismiss: z.boolean().optional(),
    }),
  );
  if (err) return err;

  let changed = false;
  if (body.dismiss === true) {
    changed = dismissNotification(user.id, id);
  } else if (body.read === true) {
    changed = markNotificationRead(user.id, id);
  } else {
    return fail(400, "invalid_action");
  }

  return changed ? ok({ ok: true, id }) : fail(404, "notification_not_found");
}
