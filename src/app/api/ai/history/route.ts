import { deleteConversation, getConversationWithMessages, listConversations } from "@/lib/ai/conversations";
import { currentUser } from "@/lib/auth";
import { getLocation } from "@/lib/catalog";
import { fail, ok, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Load authenticated user's persisted AI conversation history (strictly user-scoped, live-revalidated). */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`ai-history:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const url = new URL(req.url);
  const requestedId = url.searchParams.get("conversationId")?.trim();
  const loc = await getLocation().catch(() => null);
  const conversations = listConversations(user.id);

  if (requestedId) {
    const data = getConversationWithMessages(user.id, requestedId, { storeId: loc?.storeId ?? null });
    if (!data) return fail(404, "conversation_not_found");
    return ok({
      conversationId: data.conversation.id,
      title: data.conversation.title,
      updatedAt: data.conversation.updatedAt,
      messages: data.messages,
      conversations,
    });
  }

  // Default: return most recent conversation if one exists
  const latest = conversations[0];
  if (!latest) {
    return ok({ conversationId: null, messages: [], conversations: [] });
  }

  const data = getConversationWithMessages(user.id, latest.id, { storeId: loc?.storeId ?? null });
  return ok({
    conversationId: data?.conversation.id ?? null,
    title: data?.conversation.title ?? null,
    updatedAt: data?.conversation.updatedAt ?? null,
    messages: data?.messages ?? [],
    conversations,
  });
}

/** Delete specified conversation (or latest) owned by the authenticated user. */
export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`ai-history-del:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const url = new URL(req.url);
  const requestedId = url.searchParams.get("conversationId")?.trim();
  if (requestedId) {
    const deleted = deleteConversation(user.id, requestedId);
    if (!deleted) return fail(404, "conversation_not_found");
    return ok({ cleared: true, conversationId: requestedId });
  }

  const latest = listConversations(user.id, 1)[0];
  if (latest) deleteConversation(user.id, latest.id);
  return ok({ cleared: true });
}
