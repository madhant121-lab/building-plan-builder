import { z } from "zod";

const envSchema = z.object({
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Validated lazily so `next build` does not fail when env vars are absent. */
export function getEnv(): Env {
  cached ??= envSchema.parse(process.env);
  return cached;
}
