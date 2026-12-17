import { ApiError, GoogleGenAI } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { createGeminiAdapter, geminiClientOptions, geminiThinkingLevel, toProviderError, type GeminiClient } from "../src/providers/gemini.js";
import { ProviderError } from "../src/providers/types.js";

// The Gemini API is mocked: no network, no key needed.
function fakeClient(chunks: Array<{ text?: string; promptFeedback?: { blockReason?: string } }>, fail?: unknown) {
  const generateContentStream = vi.fn(async () => {
    if (fail) throw fail;
    return (async function* () {
      for (const chunk of chunks) yield chunk;
    })();
  });
  const get = vi.fn(async () => ({ name: "models/x" }));
  return { client: { models: { generateContentStream, get } } as unknown as GeminiClient, generateContentStream, get };
}

async function collect(stream: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = [];
  for await (const part of stream) out.push(part);
  return out;
}

describe("Gemini adapter", () => {
  it("streams text and translates neutral messages to Gemini's format", async () => {
    const { client, generateContentStream } = fakeClient([{ text: "Hel" }, { text: "lo" }, {}]);
    const adapter = createGeminiAdapter({}, client);
    const parts = await collect(
      adapter.streamChat({
        model: "test-model",
        system: "be brief",
        messages: [
          { role: "user", content: "hi" },
          { role: "assistant", content: "hello" },
          { role: "user", content: "again" },
        ],
      }),
    );
    expect(parts).toEqual(["Hel", "lo"]);
    const args = (generateContentStream.mock.calls[0] as unknown[])[0] as any;
    expect(args.model).toBe("test-model");
    expect(args.contents.map((c: any) => c.role)).toEqual(["user", "model", "user"]);
    expect(args.config.systemInstruction).toBe("be brief");
  });

  it("asks for low thinking by default, and honours GEMINI_THINKING_LEVEL", async () => {
    for (const [env, expected] of [
      [{}, { thinkingLevel: "LOW" }],
      [{ GEMINI_THINKING_LEVEL: "High" }, { thinkingLevel: "HIGH" }],
      [{ GEMINI_THINKING_LEVEL: "model" }, undefined],
    ] as const) {
      const { client, generateContentStream } = fakeClient([{ text: "ok" }]);
      await collect(createGeminiAdapter(env, client).streamChat({ model: "m", messages: [] }));
      const args = (generateContentStream.mock.calls[0] as unknown[])[0] as any;
      expect(args.config.thinkingConfig).toEqual(expected);
    }
  });

  it("reports token usage, including thinking tokens", async () => {
    const { client } = fakeClient([
      { text: "hi" },
      { usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, thoughtsTokenCount: 42 } } as any,
    ]);
    let usage: unknown;
    await collect(
      createGeminiAdapter({}, client).streamChat({ model: "m", messages: [], onUsage: (u) => (usage = u) }),
    );
    expect(usage).toEqual({ inputTokens: 10, outputTokens: 3, thinkingTokens: 42 });
  });

  it("rejects an unknown thinking level with a clear message", () => {
    expect(() => geminiThinkingLevel({ GEMINI_THINKING_LEVEL: "fast" })).toThrow(/GEMINI_THINKING_LEVEL/);
  });

  it("retries once without a thinking level when the model rejects it with HTTP 400", async () => {
    const generateContentStream = vi
      .fn()
      .mockRejectedValueOnce(new ApiError({ message: "thinking level not supported", status: 400 }))
      .mockImplementationOnce(async () =>
        (async function* () {
          yield { text: "fine" };
        })(),
      );
    const client = { models: { generateContentStream, get: vi.fn() } } as unknown as GeminiClient;
    const parts = await collect(createGeminiAdapter({}, client).streamChat({ model: "m", messages: [] }));
    expect(parts).toEqual(["fine"]);
    expect(generateContentStream).toHaveBeenCalledTimes(2);
    const second = (generateContentStream.mock.calls[1] as unknown[])[0] as any;
    expect(second.config.thinkingConfig).toBeUndefined();
  });

  it("reports a missing key as AUTH without calling the API", async () => {
    const adapter = createGeminiAdapter({});
    await expect(collect(adapter.streamChat({ model: "m", messages: [] }))).rejects.toMatchObject({
      code: "AUTH",
    });
  });

  it("reports a blocked prompt as BLOCKED", async () => {
    const { client } = fakeClient([{ promptFeedback: { blockReason: "SAFETY" } }]);
    const adapter = createGeminiAdapter({}, client);
    await expect(collect(adapter.streamChat({ model: "m", messages: [] }))).rejects.toMatchObject({
      code: "BLOCKED",
      retryable: false,
    });
  });

  it("turns an API failure into a ProviderError", async () => {
    const { client } = fakeClient([], new ApiError({ status: 503, message: "overloaded" }));
    const adapter = createGeminiAdapter({}, client);
    await expect(collect(adapter.streamChat({ model: "m", messages: [] }))).rejects.toBeInstanceOf(ProviderError);
  });

  it("checks that a model exists", async () => {
    const { client, get } = fakeClient([]);
    await createGeminiAdapter({}, client).checkModel("some-model");
    expect(get).toHaveBeenCalledWith({ model: "some-model" });
  });
});

describe("Gemini error mapping", () => {
  const cases: Array<[unknown, string]> = [
    [new ApiError({ status: 400, message: "API key not valid. Please pass a valid API key." }), "AUTH"],
    [new ApiError({ status: 403, message: "permission denied" }), "AUTH"],
    [new ApiError({ status: 404, message: "model not found" }), "MODEL_NOT_FOUND"],
    [new ApiError({ status: 429, message: "quota" }), "RATE_LIMIT"],
    [new ApiError({ status: 500, message: "internal" }), "UNAVAILABLE"],
    [new ApiError({ status: 400, message: "invalid argument" }), "BAD_REQUEST"],
    [new TypeError("fetch failed"), "UNAVAILABLE"],
    [Object.assign(new Error("aborted"), { name: "AbortError" }), "TIMEOUT"],
    [new Error("something odd"), "UNKNOWN"],
  ];
  for (const [error, code] of cases) {
    it(`${(error as Error).message} -> ${code}`, () => {
      expect(toProviderError(error, "m").code).toBe(code);
    });
  }

  it("never puts the API key in the message", () => {
    const mapped = toProviderError(new ApiError({ status: 400, message: "API key not valid: AIzaSECRET" }), "m");
    expect(mapped.message).not.toContain("AIza");
  });
});

describe("Gemini API version", () => {
  // Captures the real SDK's request without touching the network.
  async function requestedUrl(env: NodeJS.ProcessEnv): Promise<string> {
    let url = "";
    const options = geminiClientOptions(env, "test-key");
    const sdk = new GoogleGenAI({
      ...options,
      httpOptions: {
        ...options.httpOptions,
        fetch: async (input: string | URL | Request) => {
          url = String(input);
          return new Response('data: {"candidates":[{"content":{"parts":[{"text":"hi"}],"role":"model"}}]}\n\n', {
            status: 200,
            headers: { "content-type": "text/event-stream" },
          });
        },
      } as never,
    });
    const adapter = createGeminiAdapter({}, sdk);
    await collect(adapter.streamChat({ model: "m", messages: [{ role: "user", content: "hi" }] }));
    return url;
  }

  it("calls v1beta by default", async () => {
    expect(await requestedUrl({})).toContain("/v1beta/models/m:streamGenerateContent");
  });

  it("can be overridden with GEMINI_API_VERSION", async () => {
    expect(await requestedUrl({ GEMINI_API_VERSION: "v1" })).toContain("/v1/models/m:");
  });
});
