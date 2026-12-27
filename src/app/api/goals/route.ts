import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { saveBudget } from "@/lib/budget";
import { getUserProfileBundle, saveUserGoalsAndPreferences } from "@/lib/goals";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET() {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`goals-read:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  return ok(getUserProfileBundle(user.id));
}

const GoalsSchema = z.object({
  goals: z
    .array(
      z.object({
        goalId: z.string().min(1).max(40),
        customLabel: z.string().max(80).nullable().optional(),
      }),
    )
    .max(9),
  preferences: z
    .object({
      diet: z.enum(["none", "veg", "vegan", "non_veg"]).optional(),
      allergies: z.array(z.string().max(40)).max(20).optional(),
      preferredCategories: z.array(z.string().max(80)).max(20).optional(),
      shoppingFrequency: z.enum(["daily", "weekly", "biweekly", "monthly"]).optional(),
      onboardingCompleted: z.boolean().optional(),
    })
    .optional(),
  budget: z
    .object({
      period: z.enum(["weekly", "monthly"]),
      amount: z.number().min(100).max(500_000),
      savingsTarget: z.number().min(0).max(500_000).optional(),
    })
    .optional(),
});

export async function PUT(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`goals:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const [body, err] = await parseBody(req, GoalsSchema);
  if (err) return err;

  const profile = saveUserGoalsAndPreferences(user.id, {
    goals: body.goals,
    preferences: body.preferences ?? {},
  });
  const budget = body.budget ? saveBudget(user.id, body.budget) : undefined;
  return ok({ ...profile, ...(budget ? { budget } : {}) });
}
