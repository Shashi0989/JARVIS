import type { FastifyInstance } from "fastify";
import { HealthResponse } from "@jarvis/shared";
import { withTimeout, type DatabaseProbe } from "../db/probe.js";
import { SERVER_VERSION } from "../version.js";

const DB_TIMEOUT_MS = 2000;

export function registerHealthRoute(app: FastifyInstance, probe: DatabaseProbe): void {
  // The web app checks every 30 s; keep those out of the normal log.
  app.get("/health", { logLevel: "warn" }, async (_request, reply) => {
    const started = performance.now();
    let body: HealthResponse;
    try {
      await withTimeout(probe.ping(), DB_TIMEOUT_MS);
      body = {
        status: "ok",
        version: SERVER_VERSION,
        uptimeSeconds: process.uptime(),
        database: { connected: true, latencyMs: Math.round(performance.now() - started), error: null },
      };
    } catch (error) {
      app.log.warn({ err: error }, "database health check failed");
      body = {
        status: "degraded",
        version: SERVER_VERSION,
        uptimeSeconds: process.uptime(),
        database: { connected: false, latencyMs: null, error: describe(error) },
      };
    }
    // Validate our own output against the shared schema so web and server never drift.
    const checked = HealthResponse.parse(body);
    return reply.code(checked.database.connected ? 200 : 503).send(checked);
  });
}

function describe(error: unknown): string {
  if (error instanceof Error) {
    // Never echo connection strings; driver messages do not include passwords.
    return error.message.split("\n")[0]?.slice(0, 200) ?? "unknown error";
  }
  return "unknown error";
}
