import { eq } from "drizzle-orm";
import { z } from "zod";
import { clearSessionCookie, currentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { fail, ok, parseBody, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET() {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`account-read:${user.id}`, 60, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const db = getDb();
  const row = db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
      phone: schema.users.phone,
      createdAt: schema.users.createdAt,
    })
    .from(schema.users)
    .where(eq(schema.users.id, user.id))
    .get();

  if (!row) return fail(404, "Account not found");
  return ok({ profile: row });
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`account:${user.id}`, 20, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(
    req,
    z.object({
      name: z.string().trim().max(80).nullable().optional(),
      phone: z.string().trim().max(20).nullable().optional(),
    }),
  );
  if (err) return err;

  const db = getDb();
  const patch: Partial<typeof schema.users.$inferInsert> = {};
  if (body.name !== undefined) patch.name = body.name || null;
  if (body.phone !== undefined) patch.phone = body.phone || null;

  if (Object.keys(patch).length > 0) {
    db.update(schema.users).set(patch).where(eq(schema.users.id, user.id)).run();
  }
  const updated = db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
      phone: schema.users.phone,
      createdAt: schema.users.createdAt,
    })
    .from(schema.users)
    .where(eq(schema.users.id, user.id))
    .get();

  return ok({ profile: updated });
}

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return fail(401, "needs_login");
  const rl = checkRateLimit(`account:${user.id}`, 20, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfterSec);

  const [body, err] = await parseBody(
    req,
    z.object({ confirmation: z.literal("DELETE") }),
  );
  if (err) return err;
  void body;

  const db = getDb();
  // Foreign key ON DELETE CASCADE cleans up sessions, addresses, goals, prefs, budgets, orders, reminders & AI history.
  db.delete(schema.users).where(eq(schema.users.id, user.id)).run();
  await clearSessionCookie();
  return ok({ deleted: true });
}
