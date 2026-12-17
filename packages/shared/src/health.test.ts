import { describe, expect, it } from "vitest";
import { HealthResponse } from "./health.js";

describe("HealthResponse", () => {
  it("accepts a healthy response", () => {
    const parsed = HealthResponse.parse({
      status: "ok",
      version: "0.0.0",
      uptimeSeconds: 1.5,
      database: { connected: true, latencyMs: 2, error: null },
    });
    expect(parsed.database.connected).toBe(true);
  });

  it("rejects an unknown status", () => {
    const result = HealthResponse.safeParse({
      status: "fine",
      version: "0.0.0",
      uptimeSeconds: 0,
      database: { connected: false, latencyMs: null, error: "down" },
    });
    expect(result.success).toBe(false);
  });
});
