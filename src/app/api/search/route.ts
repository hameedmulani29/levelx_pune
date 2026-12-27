import { z } from "zod";
import { getLocation, keywordSearch, suggest } from "@/lib/catalog";
import { fail, ok, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const OffsetSchema = z.coerce.number().int().min(0).max(5000).default(0);

export async function GET(req: Request) {
  const rl = checkRateLimit(`search:${getClientIp(req)}`, 90, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const url = new URL(req.url);
  const s = url.searchParams.get("suggest");
  if (s != null) {
    const cleanSuggest = s.trim().slice(0, 120);
    return ok({ suggestions: cleanSuggest.length >= 2 ? await suggest(cleanSuggest) : [] });
  }

  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  if (!q) return fail(400, "q is required");

  const parsedOffset = OffsetSchema.safeParse(url.searchParams.get("offset") ?? undefined);
  if (!parsedOffset.success) {
    return fail(400, "Invalid offset parameter");
  }

  const loc = await getLocation();
  if (!loc?.storeId) return fail(409, "needs_location");
  return ok(await keywordSearch(loc.storeId, q, parsedOffset.data));
}
