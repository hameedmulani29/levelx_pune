import { aiEnabled, AI_MODEL } from "@/lib/ai/model";
import { getHealthStats } from "@/lib/catalog";
import { fail, ok } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const ai = aiEnabled()
    ? { enabled: true, model: AI_MODEL }
    : { enabled: false, mode: "deterministic_fallback" };

  try {
    const db = await getHealthStats();
    return ok({ ok: true, status: "healthy", ai, database: db });
  } catch (e) {
    console.error("Health check database error:", (e as Error).message);
    return fail(503, "database_unavailable", { ok: false, status: "unhealthy", ai });
  }
}
