import { z } from "zod";
import { createConversation, listConversations, MAX_CONVERSATION_TITLE_LEN } from "@/lib/ai/conversations";
import { currentUser } from "@/lib/auth";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET() {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`ai-conv-list:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  return ok({ conversations: listConversations(user.id) });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`ai-conv-create:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(
    req,
    z.object({
      title: z.string().max(MAX_CONVERSATION_TITLE_LEN).optional(),
    }),
  );
  if (err) return err;

  const conversation = createConversation(user.id, body.title);
  return ok({ conversation }, { status: 201 });
}
