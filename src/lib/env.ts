import "server-only";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_PATH: z.string().trim().min(1).optional(),
  APP_ORIGIN: z.string().trim().url().optional(),
  ALLOWED_ORIGINS: z.string().trim().optional(),
  NEXT_PUBLIC_APP_URL: z.string().trim().url().optional(),
  INTERNAL_API_TOKEN: z.string().trim().min(16).optional(),
  ANTHROPIC_API_KEY: z.string().trim().min(1).optional(),
  AI_MODEL: z.string().trim().min(1).optional(),
  ORDER_SIM_SECONDS: z.coerce.number().int().positive().max(3600).optional(),
});

export type ValidatedEnv = z.infer<typeof EnvSchema>;

export interface EnvValidationReport {
  valid: boolean;
  warnings: string[];
  errors: string[];
  mode: "development" | "test" | "production";
  aiConfigured: boolean;
}

/**
 * Validate server environment configuration safely without ever logging or returning secret values.
 */
export function validateServerEnv(rawEnv: Record<string, string | undefined> = process.env): EnvValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const parsed = EnvSchema.safeParse(rawEnv);

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`${issue.path.join(".") || "env"}: ${issue.message}`);
    }
  }

  const mode = parsed.success ? parsed.data.NODE_ENV : rawEnv.NODE_ENV === "production" ? "production" : "development";
  const hasOrigin = Boolean(rawEnv.APP_ORIGIN?.trim() || rawEnv.ALLOWED_ORIGINS?.trim() || rawEnv.NEXT_PUBLIC_APP_URL?.trim());

  if (mode === "production" && !hasOrigin) {
    errors.push("APP_ORIGIN or ALLOWED_ORIGINS must be explicitly configured in production.");
  }
  if (mode === "production" && rawEnv.APP_ORIGIN && !rawEnv.APP_ORIGIN.startsWith("https://")) {
    warnings.push("APP_ORIGIN is not HTTPS in production; Secure session cookies require HTTPS.");
  }
  if (mode === "production" && !rawEnv.DATABASE_PATH?.trim()) {
    warnings.push("DATABASE_PATH is not set; defaulting to ./data/zuno.db. Mount a persistent volume in production.");
  }

  return {
    valid: errors.length === 0,
    warnings,
    errors,
    mode,
    aiConfigured: Boolean(rawEnv.ANTHROPIC_API_KEY?.trim()),
  };
}
