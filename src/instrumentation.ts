export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { validateServerEnv } = await import("./lib/env");
  const report = validateServerEnv(process.env);
  if (report.warnings.length > 0) {
    console.warn("[env] Configuration warnings:", report.warnings.join(" | "));
  }
  if (!report.valid) {
    // Log sanitized errors without exposing any secret values or crashing static build steps.
    console.error("[env] Invalid environment configuration:", report.errors.join(" | "));
  }
}
