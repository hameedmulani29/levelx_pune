import { fail, ok, tooManyRequests } from "@/lib/http";
import { cancelOrder, getOrder } from "@/lib/orders";
import { currentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`order-read:${user.id}`, 90, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const id = parseId((await params).id);
  if (!id) return fail(400, "Invalid order ID");
  const order = await getOrder(user.id, id);
  return order ? ok(order) : fail(404, "Order not found");
}

/** POST = cancel (only before packing). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`order-cancel:${user.id}`, 15, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const id = parseId((await params).id);
  if (!id) return fail(400, "Invalid order ID");
  const res = await cancelOrder(user.id, id);
  if (res.ok) return ok(res);
  return res.reason === "not_found"
    ? fail(404, "Order not found")
    : fail(409, "Order is already packed and can't be cancelled");
}
