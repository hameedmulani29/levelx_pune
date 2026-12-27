import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { getLocation } from "@/lib/catalog";
import { fail, ok, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { buildRecommendationSections, getPersonalizedRecommendations } from "@/lib/recommendations";
import { RECOMMENDATION_LIMITS } from "@/lib/recommendations/config";

export const runtime = "nodejs";

const QuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(RECOMMENDATION_LIMITS.maxLimit).optional(),
  maxPrice: z.coerce.number().positive().max(100_000).optional(),
  mode: z.enum(["sections", "list"]).default("sections"),
  section: z
    .enum(["recommended_for_you", "based_on_goals", "within_budget", "you_may_want_again"])
    .optional(),
});

/**
 * GET /api/recommendations
 *
 * Returns personalized, explainable recommendations grounded in live SQLite inventory.
 * - Requires an active delivery location cookie (returns 409 needs_location if missing).
 * - Personalization strictly uses the authenticated server-side session user ID.
 * - Never trusts any client-supplied userId parameter.
 * - Returns zero private user profile data (no email, allergies, or raw order details).
 */
export async function GET(req: Request) {
  const user = await currentUser().catch(() => null);
  const rlKey = user ? `rec:${user.id}` : `rec:anon:${getClientIp(req)}`;
  const rl = checkRateLimit(rlKey, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const url = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    limit: url.searchParams.get("limit") ?? undefined,
    maxPrice: url.searchParams.get("maxPrice") ?? undefined,
    mode: url.searchParams.get("mode") ?? undefined,
    section: url.searchParams.get("section") ?? undefined,
  });
  if (!parsed.success) {
    return fail(400, "invalid_query", { issues: parsed.error.issues.map((i) => i.message) });
  }

  const loc = await getLocation();
  if (!loc?.storeId) {
    return fail(409, "needs_location");
  }

  const { limit, maxPrice, mode, section } = parsed.data;

  // Flat list mode
  if (mode === "list") {
    const items = getPersonalizedRecommendations(loc.storeId, user?.id ?? null, {
      limit: limit ?? RECOMMENDATION_LIMITS.defaultLimit,
      maxPrice,
    });
    const hasPersonalSignal = items.some((i) => !i.reasons.every((r) => r === "available_fallback" || r === "discount"));
    return ok({
      storeId: loc.storeId,
      personalized: Boolean(user) && hasPersonalSignal,
      items: items.map((item) => ({
        product: item.card,
        badge: item.badge,
        explanation: item.explanation,
        reasons: item.reasons,
        score: item.score,
        topCategoryName: item.topCategoryName,
      })),
    });
  }

  // Sections mode (default for homepage integration)
  const payload = buildRecommendationSections(loc.storeId, user?.id ?? null, { maxPrice });
  const sections = section ? payload.sections.filter((s) => s.id === section) : payload.sections;

  return ok({
    storeId: payload.storeId,
    personalized: payload.personalized,
    signals: {
      hasGoals: payload.hasGoals,
      hasPreferredCategories: payload.hasPreferredCategories,
      hasBudget: payload.hasBudget,
      hasPurchaseHistory: payload.hasPurchaseHistory,
    },
    budgetContext: payload.budgetContext,
    sections: sections.map((s) => ({
      id: s.id,
      title: s.title,
      subtitle: s.subtitle,
      seeAllHref: s.seeAllHref,
      personalized: s.personalized,
      items: (limit ? s.items.slice(0, limit) : s.items).map((item) => ({
        product: item.card,
        badge: item.badge,
        explanation: item.explanation,
        reasons: item.reasons,
        score: item.score,
        topCategoryName: item.topCategoryName,
      })),
    })),
  });
}
