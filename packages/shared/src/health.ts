import { z } from "zod";

/** Response of GET /health. */
export const HealthResponse = z.object({
  status: z.enum(["ok", "degraded"]),
  version: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  database: z.object({
    connected: z.boolean(),
    latencyMs: z.number().nonnegative().nullable(),
    error: z.string().nullable(),
  }),
});
export type HealthResponse = z.infer<typeof HealthResponse>;
