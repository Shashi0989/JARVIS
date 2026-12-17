import { HealthResponse } from "@jarvis/shared";
import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import type { DatabaseProbe } from "../src/db/probe.js";

const config = { corsOrigins: ["http://192.168.1.50:5173"], logLevel: "silent" };
let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function start(probe: DatabaseProbe) {
  app = await buildApp({ config, probe });
  return app;
}

describe("GET /health", () => {
  it("reports the database connected when the probe answers", async () => {
    const server = await start({ ping: async () => {} });
    const response = await server.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    const body = HealthResponse.parse(response.json());
    expect(body.status).toBe("ok");
    expect(body.database.connected).toBe(true);
    expect(body.database.error).toBeNull();
  });

  it("returns 503 with the error when the database is down", async () => {
    const server = await start({
      ping: async () => {
        throw new Error("connect ECONNREFUSED 127.0.0.1:5432");
      },
    });
    const response = await server.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(503);
    const body = HealthResponse.parse(response.json());
    expect(body.status).toBe("degraded");
    expect(body.database.connected).toBe(false);
    expect(body.database.error).toContain("ECONNREFUSED");
  });

  it("times out instead of hanging when the database never answers", async () => {
    const server = await start({ ping: () => new Promise<void>(() => {}) });
    const response = await server.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(503);
    expect(response.json().database.error).toMatch(/timed out/);
  });
});

describe("CORS", () => {
  it("allows an origin listed in CORS_ORIGINS", async () => {
    const server = await start({ ping: async () => {} });
    const response = await server.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "http://192.168.1.50:5173" },
    });
    expect(response.headers["access-control-allow-origin"]).toBe("http://192.168.1.50:5173");
  });

  it("does not allow an unlisted origin", async () => {
    const server = await start({ ping: async () => {} });
    const response = await server.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "http://evil.example" },
    });
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
