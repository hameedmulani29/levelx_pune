import { currentUser } from "@/lib/auth";
import { ok } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const user = await currentUser();
  return ok({ user });
}
