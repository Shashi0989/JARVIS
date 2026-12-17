import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.js";

const base = { DATABASE_URL: "postgresql://jarvis:x@localhost:5432/jarvis" };

describe("loadConfig", () => {
  it("defaults to listening on every interface, port 3000", () => {
    const config = loadConfig({ ...base });
    expect(config.host).toBe("0.0.0.0");
    expect(config.port).toBe(3000);
    expect(config.nodeEnv).toBe("development");
  });

  it("reads CORS origins as a trimmed comma-separated list", () => {
    const config = loadConfig({
      ...base,
      CORS_ORIGINS: " http://localhost:5173 , http://192.168.1.50:5173,, ",
    });
    expect(config.corsOrigins).toEqual(["http://localhost:5173", "http://192.168.1.50:5173"]);
  });

  it("requires DATABASE_URL", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
  });

  it("rejects a DATABASE_URL that is not PostgreSQL", () => {
    expect(() => loadConfig({ DATABASE_URL: "mysql://x" })).toThrow(/postgresql/);
  });

  it("rejects a port out of range", () => {
    expect(() => loadConfig({ ...base, PORT: "70000" })).toThrow(ConfigError);
  });

  it("refuses to start in production mode until Milestone 5", () => {
    expect(() => loadConfig({ ...base, NODE_ENV: "production" })).toThrow(/Refusing to start/);
  });
});
