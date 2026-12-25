import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { updateRestockReminder } from "@/lib/replenishment";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`restock:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return fail(400, "Invalid reminder ID");

  const [body, err] = await parseBody(
    req,
    z.object({
      snoozeDays: z.number().int().min(1).max(90).optional(),
      dismiss: z.boolean().optional(),
      disabled: z.boolean().optional(),
      overrideDays: z.number().int().min(1).max(365).optional(),
    }),
  );
  if (err) return err;

  const updated = updateRestockReminder(user.id, id, body);
  return updated ? ok({ reminder: updated }) : fail(404, "Reminder not found");
}
