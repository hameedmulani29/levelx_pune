import { z } from "zod";
import {
  deleteConversation,
  getConversationWithMessages,
  MAX_CONVERSATION_TITLE_LEN,
  renameConversation,
} from "@/lib/ai/conversations";
import { currentUser } from "@/lib/auth";
import { getLocation } from "@/lib/catalog";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: RouteCtx) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`ai-conv-get:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const { id } = await ctx.params;
  if (!id || id.length > 100) return fail(400, "invalid_conversation_id");

  const loc = await getLocation().catch(() => null);
  const data = getConversationWithMessages(user.id, id, { storeId: loc?.storeId ?? null });
  if (!data) return fail(404, "conversation_not_found");

  return ok(data);
}

export async function PATCH(req: Request, ctx: RouteCtx) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`ai-conv-rename:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const { id } = await ctx.params;
  if (!id || id.length > 100) return fail(400, "invalid_conversation_id");

  const [body, err] = await parseBody(
    req,
    z.object({
      title: z.string().trim().min(1).max(MAX_CONVERSATION_TITLE_LEN),
    }),
  );
  if (err) return err;

  const updated = renameConversation(user.id, id, body.title);
  if (!updated) return fail(404, "conversation_not_found");

  return ok({ conversation: updated });
}

export async function DELETE(_req: Request, ctx: RouteCtx) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`ai-conv-del:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const { id } = await ctx.params;
  if (!id || id.length > 100) return fail(400, "invalid_conversation_id");

  const deleted = deleteConversation(user.id, id);
  if (!deleted) return fail(404, "conversation_not_found");

  return ok({ deleted: true, conversationId: id });
}
