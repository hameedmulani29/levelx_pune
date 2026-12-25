import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { getBudgetSummary, saveBudget } from "@/lib/budget";
import { getLocation } from "@/lib/catalog";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const QuerySchema = z.object({
  period: z.enum(["weekly", "monthly"]).optional(),
});

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");

  const rl = checkRateLimit(`budget-read:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const url = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    period: url.searchParams.get("period") ?? undefined,
  });
  if (!parsed.success) {
    return fail(400, "invalid_query", { issues: parsed.error.issues.map((i) => i.message) });
  }

  const loc = await getLocation().catch(() => null);
  return ok(
    getBudgetSummary(user.id, {
      periodOverride: parsed.data.period,
      storeId: loc?.storeId ?? null,
    }),
  );
}

export async function PUT(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`budget:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const [body, err] = await parseBody(
    req,
    z.object({
      period: z.enum(["weekly", "monthly"]),
      amount: z.number().min(0).max(500_000),
      savingsTarget: z.number().min(0).max(500_000).optional(),
      categoryBudgets: z.record(z.string(), z.number().min(0).max(500_000)).optional(),
    }),
  );
  if (err) return err;
  return ok(saveBudget(user.id, body));
}
