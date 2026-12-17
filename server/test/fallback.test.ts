import { describe, expect, it } from "vitest";
import { streamWithFallback, type Candidate, type RoleStreamEvent } from "../src/ai/roles.js";
import { createMockAdapter } from "../src/providers/mock.js";
import { ProviderError, type ApiAdapter } from "../src/providers/types.js";

const mock = createMockAdapter();
const candidate = (modelName: string, adapter: ApiAdapter = mock): Candidate => ({
  providerId: "mock",
  modelName,
  adapter,
});

async function run(candidates: Candidate[]) {
  const events: RoleStreamEvent[] = [];
  try {
    for await (const event of streamWithFallback(candidates, { messages: [{ role: "user", content: "hi" }] })) {
      events.push(event);
    }
    return { events, error: undefined };
  } catch (error) {
    return { events, error: error as ProviderError };
  }
}

const text = (events: RoleStreamEvent[]) =>
  events.flatMap((e) => (e.type === "delta" ? [e.text] : [])).join("");

describe("role fallback", () => {
  it("uses the first model when it works", async () => {
    const { events, error } = await run([candidate("echo")]);
    expect(error).toBeUndefined();
    expect(events[0]).toEqual({ type: "model", providerId: "mock", modelName: "echo" });
    expect(text(events)).toBe("echo: hi");
  });

  it("falls back to the next model when the first fails before answering, and reports it", async () => {
    const { events, error } = await run([candidate("fail:RATE_LIMIT"), candidate("echo")]);
    expect(error).toBeUndefined();
    expect(events.map((e) => e.type)).toContain("fallback");
    const fallback = events.find((e) => e.type === "fallback");
    expect(fallback).toMatchObject({ fromModelName: "fail:RATE_LIMIT" });
    expect(text(events)).toBe("echo: hi");
  });

  it("does not switch models once text has streamed", async () => {
    const { events, error } = await run([candidate("fail-mid:UNAVAILABLE"), candidate("echo")]);
    expect(error?.code).toBe("UNAVAILABLE");
    expect(events.some((e) => e.type === "fallback")).toBe(false);
    expect(text(events)).toBe("echo");
  });

  it("does not retry an error another model cannot fix", async () => {
    const refusing: ApiAdapter = {
      ...mock,
      async *streamChat() {
        throw new ProviderError("BLOCKED", "refused", false);
      },
    };
    const { error, events } = await run([candidate("x", refusing), candidate("echo")]);
    expect(error?.code).toBe("BLOCKED");
    expect(events.some((e) => e.type === "fallback")).toBe(false);
  });

  it("reports the last error when every model fails", async () => {
    const { error } = await run([candidate("fail:RATE_LIMIT"), candidate("fail:UNAVAILABLE")]);
    expect(error?.code).toBe("UNAVAILABLE");
  });

  it("reports NO_PROVIDER when nothing is assigned", async () => {
    const { error } = await run([]);
    expect(error?.code).toBe("NO_PROVIDER");
  });
});
