import { NextResponse } from "next/server";
import { z } from "zod";

export const DEFAULT_MAX_BODY_BYTES = 64 * 1024; // 64 KiB

export const ok = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);
export const fail = (status: number, error: string, extra?: Record<string, unknown>, headers?: HeadersInit) =>
  NextResponse.json({ error, ...extra }, { status, headers });
export const tooManyRequests = (retryAfterSec: number) =>
  fail(429, `Too many requests. Please wait ${retryAfterSec}s and try again.`, undefined, {
    "Retry-After": String(retryAfterSec),
  });

export async function parseBody<T extends z.ZodType>(
  req: Request,
  schema: T,
  maxBytes = DEFAULT_MAX_BODY_BYTES,
): Promise<[z.infer<T>, null] | [null, NextResponse]> {
  const declaredLen = req.headers.get("content-length");
  if (declaredLen !== null) {
    const n = Number(declaredLen);
    if (Number.isFinite(n) && n > maxBytes) {
      return [null, fail(413, "Request body too large")];
    }
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    return [null, fail(400, "Could not read request body")];
  }

  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    return [null, fail(413, "Request body too large")];
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return [null, fail(400, "Invalid JSON body")];
  }

  const res = schema.safeParse(raw);
  if (!res.success) return [null, fail(400, "Invalid request", { issues: res.error.issues })];
  return [res.data, null];
}

export const CartLinesSchema = z.array(z.object({ variantId: z.number().int().positive(), qty: z.number().int().min(0).max(50) })).max(100);
