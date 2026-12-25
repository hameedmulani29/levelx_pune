import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { getLocation } from "@/lib/catalog";
import { fail, ok, tooManyRequests } from "@/lib/http";
import {
  listNotifications,
  reconcileBudgetNotifications,
  reconcileRestockNotifications,
} from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const QuerySchema = z.object({
  category: z.enum(["all", "restock", "orders", "budget", "system"]).default("all"),
  unread: z.enum(["0", "1"]).optional(),
  reconcile: z.enum(["0", "1"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(5000).default(0),
});

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`notif-list:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const url = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    category: url.searchParams.get("category") ?? undefined,
    unread: url.searchParams.get("unread") ?? undefined,
    reconcile: url.searchParams.get("reconcile") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
    offset: url.searchParams.get("offset") ?? undefined,
  });
  if (!parsed.success) {
    return fail(400, "invalid_query", { issues: parsed.error.issues.map((i) => i.message) });
  }

  // Trigger idempotent restock & budget reconciliation only when explicitly requested
  // (e.g., opening Notification Center), never on every unrelated page request.
  if (parsed.data.reconcile === "1") {
    const loc = await getLocation().catch(() => null);
    reconcileRestockNotifications(user.id, { storeId: loc?.storeId ?? null });
    reconcileBudgetNotifications(user.id, { storeId: loc?.storeId ?? null });
  }

  const data = listNotifications(user.id, {
    category: parsed.data.category,
    unreadOnly: parsed.data.unread === "1",
    limit: parsed.data.limit,
    offset: parsed.data.offset,
  });

  return ok(data);
}
