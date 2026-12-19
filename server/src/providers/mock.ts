import { ProviderError, type ApiAdapter, type ChatRequest } from "./types.js";

/**
 * A fake provider for tests. It proves every feature works without any real AI.
 * Behaviour is chosen by the model name:
 *   echo            replies "echo: <last user message>" in small chunks
 *   fail:<CODE>     throws ProviderError(<CODE>) before any output
 *   fail-mid:<CODE> streams one chunk, then throws
 */
export function createMockAdapter(): ApiAdapter {
  return {
    adapter: "mock",
    kind: "API",

    async *streamChat(request: ChatRequest): AsyncIterable<string> {
      const [mode, code] = request.model.split(":");
      if (mode === "fail") {
        throw new ProviderError((code ?? "UNKNOWN") as ProviderError["code"], `mock failure ${code}`, true);
      }
      const last = [...request.messages].reverse().find((m) => m.role === "user")?.content ?? "";
      const reply = `echo: ${last}`;
      if (mode === "fail-mid") {
        yield reply.slice(0, 4);
        throw new ProviderError((code ?? "UNKNOWN") as ProviderError["code"], `mock failure ${code}`, true);
      }
      for (let i = 0; i < reply.length; i += 5) {
        if (request.signal?.aborted) return;
        yield reply.slice(i, i + 5);
      }
    },

    async checkModel(model: string): Promise<void> {
      if (model.startsWith("fail")) {
        throw new ProviderError("MODEL_NOT_FOUND", `mock has no model ${model}`, true);
      }
    },
  };
}
