import { z } from "zod";

const csv = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  );

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // 0.0.0.0 listens on every network interface so the phone can reach the PC on home Wi-Fi.
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required (see server/.env.example)")
    .refine((value) => /^postgres(ql)?:\/\//.test(value), "DATABASE_URL must start with postgresql://"),
  // Comma-separated list of web origins allowed to call the API, e.g. the PC and the LAN address.
  CORS_ORIGINS: csv,
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export type Config = {
  nodeEnv: "development" | "test" | "production";
  host: string;
  port: number;
  databaseUrl: string;
  corsOrigins: string[];
  logLevel: string;
};

export class ConfigError extends Error {
  override name = "ConfigError";
}

/** Read and validate configuration. Throws ConfigError with every problem listed. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(env)"}: ${issue.message}`)
      .join("\n");
    throw new ConfigError(`Invalid configuration:\n${problems}`);
  }
  const value = parsed.data;

  // Brief: until authentication, per-user isolation, rate limiting and HTTPS exist,
  // the server must refuse to start in production mode.
  if (value.NODE_ENV === "production") {
    throw new ConfigError(
      "Refusing to start with NODE_ENV=production: authentication, per-user data isolation, " +
        "rate limiting and HTTPS are not implemented yet (Milestone 5).",
    );
  }

  return {
    nodeEnv: value.NODE_ENV,
    host: value.HOST,
    port: value.PORT,
    databaseUrl: value.DATABASE_URL,
    corsOrigins: value.CORS_ORIGINS,
    logLevel: value.LOG_LEVEL,
  };
}
