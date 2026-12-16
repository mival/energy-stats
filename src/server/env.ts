import "server-only";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z
    .string()
    .min(1)
    .refine(
      (v) => /^(postgres|postgresql|pglite):/.test(v),
      "Use a postgres:// URL, or pglite:<folder> for local work.",
    ),
  APP_PUBLIC_URL: z.url().optional(),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(60),
  ANTHROPIC_API_KEY: z.string().optional(),
  OCR_MODEL: z.string().default("claude-opus-5-5"),
  // Email reminders. They are on when SMTP_HOST and SMTP_FROM are set.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  // true = TLS from the start (port 465). false = STARTTLS.
  SMTP_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const result = schema.safeParse(process.env);
    if (!result.success) {
      const issues = result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("\n");
      throw new Error(`Environment variables are not correct:\n${issues}`);
    }
    cached = result.data;
  }
  return cached;
}
