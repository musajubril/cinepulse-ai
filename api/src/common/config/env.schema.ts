import { z } from 'zod';

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4001),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),
  REDIS_URL: z.string().optional().transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
  FRONTEND_URL: z.string().url().default('http://localhost:3001'),
  JWT_SECRET: z.string().min(16).default('cinepulse-local-dev-jwt-secret-key-min-32-chars'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  TMDB_API_KEY: z.string().optional().transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
  GEMINI_API_KEY: z.string().optional().transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  STRIPE_SECRET_KEY: z.string().optional().transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
  STRIPE_WEBHOOK_SECRET: z.string().optional().transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
  STRIPE_PRICE_ID: z.string().optional().transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
  ENABLE_BILLING_SANDBOX: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
});

export type EnvConfig = z.infer<typeof EnvSchema>;

export function validateEnv(raw: Record<string, unknown>): EnvConfig {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}
