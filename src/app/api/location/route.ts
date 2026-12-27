import { z } from "zod";
import { LOCATION_COOKIE } from "@/lib/config";
import { resolveLocation } from "@/lib/catalog";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import type { DeliveryLocation } from "@/lib/types";

export async function POST(req: Request) {
  const rl = checkRateLimit(`location:${getClientIp(req)}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(
    req,
    z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), label: z.string().min(1).max(120), addressId: z.number().int().nullable().optional() }),
  );
  if (err) return err;
  try {
    const res = await resolveLocation(body.lat, body.lng);
    const loc: DeliveryLocation = {
      label: body.label,
      lat: body.lat,
      lng: body.lng,
      storeId: res.store?.id ?? null,
      etaMinutes: res.etaMinutes,
      addressId: body.addressId ?? null,
    };
    const response = ok({ serviceable: res.serviceable, location: loc, store: res.store, stores: res.stores });
    response.cookies.set(LOCATION_COOKIE, encodeURIComponent(JSON.stringify(loc)), { path: "/", maxAge: 60 * 60 * 24 * 90, sameSite: "lax" });
    return response;
  } catch (e) {
    console.error("Failed to resolve delivery location:", e);
    return fail(500, "Could not resolve delivery location. Please try again.");
  }
}
