import { ChatEvent, ConversationDetail } from "@jarvis/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { ConversationService } from "../src/conversation/service.js";
import { AdapterRegistry, ensureDefaultRegistry } from "../src/providers/index.js";
import { createMockAdapter } from "../src/providers/mock.js";
import { resetDatabase, testDatabaseUrl, testPrisma } from "./helpers/db.js";

// End to end with the mock provider: no real AI involved.
describe.skipIf(!testDatabaseUrl())("chat (integration, mock provider)", () => {
  const prisma = testDatabaseUrl() ? testPrisma() : undefined!;
  const adapters = new AdapterRegistry({}, { mock: () => createMockAdapter() });
  let app: FastifyInstance;

  async function assign(...modelNames: string[]) {
    await prisma.provider.create({ data: { id: "mock", displayName: "Mock", adapter: "mock", kind: "API" } });
    for (const [position, name] of modelNames.entries()) {
      const model = await prisma.aiModel.create({
        data: { providerId: "mock", name, capabilities: ["TEXT", "STREAMING"] },
      });
      await prisma.roleAssignment.create({ data: { role: "CONVERSATION", position, modelId: model.id } });
    }
  }

  async function send(body: object) {
    const response = await app.inject({ method: "POST", url: "/api/chat", payload: body });
    const events = response.body
      .split("\n\n")
      .filter((block) => block.startsWith("data: "))
      .map((block) => ChatEvent.parse(JSON.parse(block.slice(6))));
    return { response, events };
  }

  beforeAll(async () => {
    app = await buildApp({
      config: { corsOrigins: [], logLevel: "silent" },
      probe: { ping: async () => {} },
      conversations: new ConversationService(prisma, adapters),
      prisma,
    });
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it("streams a reply over SSE and saves both messages", async () => {
    await assign("echo");
    const { response, events } = await send({ content: "hello jarvis" });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/event-stream");
    const types = events.map((e) => e.type);
    expect(types.slice(0, 2)).toEqual(["start", "model"]);
    expect(types.at(-1)).toBe("done");
    expect(types.filter((t) => t === "delta").length).toBeGreaterThan(1);
    const deltas = events.flatMap((e) => (e.type === "delta" ? [e.text] : [])).join("");
    expect(deltas).toBe("echo: hello jarvis");

    const start = events[0] as Extract<ChatEvent, { type: "start" }>;
    const detail = ConversationDetail.parse(
      (await app.inject({ method: "GET", url: `/api/conversations/${start.conversationId}` })).json(),
    );
    expect(detail.title).toBe("hello jarvis");
    expect(detail.messages.map((m) => [m.role, m.content])).toEqual([
      ["USER", "hello jarvis"],
      ["ASSISTANT", "echo: hello jarvis"],
    ]);
    expect(detail.messages[1]).toMatchObject({ providerId: "mock", modelName: "echo", error: null });
  });

  it("streams over a real HTTP connection and still falls back (request close must not abort)", async () => {
    await assign("fail:RATE_LIMIT", "echo");
    const address = await app.listen({ host: "127.0.0.1", port: 0 });
    const response = await fetch(`${address}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: "over http" }),
    });
    const body = await response.text();
    expect(body).toContain('"type":"fallback"');
    expect(body).toContain('"type":"done"');
  });

  it("continues an existing conversation and lists it", async () => {
    await assign("echo");
    const first = await send({ content: "one" });
    const conversationId = (first.events[0] as Extract<ChatEvent, { type: "start" }>).conversationId;
    await send({ conversationId, content: "two", inputMode: "VOICE" });

    const detail = ConversationDetail.parse(
      (await app.inject({ method: "GET", url: `/api/conversations/${conversationId}` })).json(),
    );
    expect(detail.messages).toHaveLength(4);
    expect(detail.messages[2]).toMatchObject({ content: "two", inputMode: "VOICE" });

    const list = (await app.inject({ method: "GET", url: "/api/conversations" })).json();
    expect(list.conversations).toHaveLength(1);
  });

  it("falls back and tells the client when the first model fails", async () => {
    await assign("fail:RATE_LIMIT", "echo");
    const { events } = await send({ content: "hi" });
    expect(events.map((e) => e.type)).toContain("fallback");
    expect(events.at(-1)?.type).toBe("done");
  });

  it("sends a clear error event, not a crash, when every model fails", async () => {
    await assign("fail:AUTH");
    const { response, events } = await send({ content: "hi" });
    expect(response.statusCode).toBe(200);
    expect(events.at(-1)).toMatchObject({ type: "error", code: "AUTH", assistantMessageId: null });

    // The user's message is kept; no empty assistant message is stored.
    const conversationId = (events[0] as Extract<ChatEvent, { type: "start" }>).conversationId;
    const detail = ConversationDetail.parse(
      (await app.inject({ method: "GET", url: `/api/conversations/${conversationId}` })).json(),
    );
    expect(detail.messages.map((m) => m.role)).toEqual(["USER"]);
  });

  it("keeps a partial reply with its error when a model fails mid-stream", async () => {
    await assign("fail-mid:UNAVAILABLE");
    const { events } = await send({ content: "hi" });
    const error = events.at(-1) as Extract<ChatEvent, { type: "error" }>;
    expect(error.code).toBe("UNAVAILABLE");
    expect(error.assistantMessageId).not.toBeNull();
  });

  it("reports NO_PROVIDER when no model is configured", async () => {
    const { events } = await send({ content: "hi" });
    expect(events.at(-1)).toMatchObject({ type: "error", code: "NO_PROVIDER" });
  });

  it("rejects an empty message with 400 and an unknown conversation with 404", async () => {
    expect((await send({ content: "  " })).response.statusCode).toBe(400);
    const missing = await send({ content: "hi", conversationId: "00000000-0000-4000-8000-0000000000ff" });
    expect(missing.response.statusCode).toBe(404);
  });

  it("registers the default model once from GEMINI_MODEL and never overwrites it", async () => {
    expect(await ensureDefaultRegistry(prisma, { GEMINI_MODEL: "model-a" })).toContain("model-a");
    expect(await ensureDefaultRegistry(prisma, { GEMINI_MODEL: "model-b" })).toBeNull();
    const registry = (await app.inject({ method: "GET", url: "/api/ai/registry" })).json();
    expect(registry.roles).toEqual([{ role: "CONVERSATION", position: 0, providerId: "gemini", modelName: "model-a" }]);
  });
});
