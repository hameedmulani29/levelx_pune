import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  FeedbackTypeSchema,
  listUserFeedback,
  restoreAllFeedback,
  undoFeedback,
  upsertFeedback,
} from "@/lib/recommendations/feedback";

export const runtime = "nodejs";

export async function GET() {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`rec-fb-read:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  return ok({ feedback: listUserFeedback(user.id) });
}

const SubmitFeedbackSchema = z.object({
  productId: z.number().int().positive(),
  variantId: z.number().int().positive().nullable().optional(),
  feedbackType: FeedbackTypeSchema,
  reason: z.string().max(160).nullable().optional(),
});

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`rec-fb-write:${user.id}`, 40, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(req, SubmitFeedbackSchema);
  if (err) return err;

  try {
    const feedback = upsertFeedback(user.id, body);
    return ok({ feedback }, { status: 201 });
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === "product_not_found") return fail(404, "product_not_found");
    if (msg === "invalid_variant") return fail(400, "invalid_variant");
    return fail(500, "Could not save feedback");
  }
}

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`rec-fb-del:${user.id}`, 40, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const url = new URL(req.url);
  if (url.searchParams.get("all") === "1") {
    const restoredCount = restoreAllFeedback(user.id);
    return ok({ ok: true, restoredCount });
  }

  const productId = Number(url.searchParams.get("productId"));
  if (!Number.isInteger(productId) || productId <= 0) {
    return fail(400, "invalid_product_id");
  }

  const removed = undoFeedback(user.id, productId);
  return removed ? ok({ ok: true, productId }) : fail(404, "feedback_not_found");
}
