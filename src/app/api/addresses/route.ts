import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET() {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`addresses-read:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const db = getDb();
  const rows = db
    .select()
    .from(schema.addresses)
    .where(eq(schema.addresses.userId, user.id))
    .orderBy(desc(schema.addresses.createdAt))
    .all();
  return ok({ addresses: rows });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`addresses:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const [body, err] = await parseBody(
    req,
    z.object({
      label: z.string().min(1).max(30),
      line1: z.string().min(3).max(200),
      area: z.string().max(100).default(""),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    }),
  );
  if (err) return err;
  const db = getDb();
  const inserted = db
    .insert(schema.addresses)
    .values({
      userId: user.id,
      label: body.label,
      line1: body.line1,
      area: body.area,
      lat: body.lat,
      lng: body.lng,
      createdAt: new Date().toISOString(),
    })
    .returning()
    .get();
  return ok({ address: inserted });
}

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`addresses:${user.id}`, 30, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return fail(400, "Valid id is required");
  const db = getDb();
  db.delete(schema.addresses).where(and(eq(schema.addresses.id, id), eq(schema.addresses.userId, user.id))).run();
  return ok({ deleted: id });
}
