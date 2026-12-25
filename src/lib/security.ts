/**
 * Edge-compatible CSRF / Origin validation for state-changing API requests.
 *
 * Rules:
 * - Safe methods (GET, HEAD, OPTIONS) are never blocked.
 * - Never blindly trusts the incoming Host header.
 * - Validates Origin against an explicit allowlist (APP_ORIGIN / ALLOWED_ORIGINS,
 *   plus localhost / 127.0.0.1 defaults when running locally).
 * - Deliberately handles missing Origin headers: rejects by default unless
 *   explicitly authenticated via INTERNAL_API_TOKEN (server-to-server) or
 *   marked `Sec-Fetch-Site: same-origin` by a modern browser.
 */

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const DEFAULT_LOCAL_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"];

export function parseOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function getAllowedOrigins(env: Record<string, string | undefined> = process.env): Set<string> {
  const allowed = new Set<string>();
  const rawList = [env.APP_ORIGIN, env.NEXT_PUBLIC_APP_URL, ...(env.ALLOWED_ORIGINS?.split(",") ?? [])];

  for (const item of rawList) {
    const parsed = parseOrigin(item?.trim() ?? null);
    if (parsed) allowed.add(parsed);
  }

  // Only add localhost defaults when no production origins are configured or outside production.
  if (allowed.size === 0 || env.NODE_ENV !== "production") {
    for (const local of DEFAULT_LOCAL_ORIGINS) {
      allowed.add(local);
    }
  }

  return allowed;
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function hasValidInternalBearerToken(req: Request, env: Record<string, string | undefined>): boolean {
  const expected = env.INTERNAL_API_TOKEN?.trim();
  if (!expected) return false;
  const auth = req.headers.get("authorization");
  if (!auth || !auth.startsWith("Bearer ")) return false;
  const provided = auth.slice("Bearer ".length).trim();
  if (!provided) return false;
  return constantTimeEquals(provided, expected);
}

export interface OriginValidationResult {
  allowed: boolean;
  reason?: "invalid_origin" | "untrusted_origin" | "missing_origin" | "cross_site";
}

export function validateRequestOrigin(
  req: Request,
  env: Record<string, string | undefined> = process.env,
): OriginValidationResult {
  if (!UNSAFE_METHODS.has(req.method.toUpperCase())) {
    return { allowed: true };
  }

  // Explicit server-to-server integration mechanism using configured shared secret.
  if (hasValidInternalBearerToken(req, env)) {
    return { allowed: true };
  }

  const secFetchSite = req.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") {
    return { allowed: false, reason: "cross_site" };
  }

  const allowedOrigins = getAllowedOrigins(env);
  const originHeader = req.headers.get("origin");

  if (originHeader !== null) {
    const parsedOrigin = parseOrigin(originHeader);
    if (!parsedOrigin) {
      return { allowed: false, reason: "invalid_origin" };
    }
    if (!allowedOrigins.has(parsedOrigin)) {
      return { allowed: false, reason: "untrusted_origin" };
    }
    return { allowed: true };
  }

  // Missing Origin header: check Referer if provided, otherwise require explicit same-origin browser signal.
  const refererHeader = req.headers.get("referer");
  if (refererHeader !== null) {
    const refererOrigin = parseOrigin(refererHeader);
    if (!refererOrigin) {
      return { allowed: false, reason: "invalid_origin" };
    }
    if (!allowedOrigins.has(refererOrigin)) {
      return { allowed: false, reason: "untrusted_origin" };
    }
    return { allowed: true };
  }

  if (secFetchSite === "same-origin") {
    return { allowed: true };
  }

  return { allowed: false, reason: "missing_origin" };
}
