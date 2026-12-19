import { ApiError, GoogleGenAI, ThinkingLevel, type Content } from "@google/genai";
import { ProviderError, type ApiAdapter, type ChatRequest } from "./types.js";

/** Default capabilities for a Gemini model when it is first registered. Editable data afterwards. */
export const GEMINI_DEFAULT_CAPABILITIES = [
  "TEXT",
  "STREAMING",
  "JSON_OUTPUT",
  "TOOL_CALLING",
  "VISION",
  "WEB_GROUNDING",
] as const;

/** The parts of the SDK client this adapter uses, so tests can pass a fake. */
export interface GeminiClient {
  models: {
    generateContentStream: GoogleGenAI["models"]["generateContentStream"];
    get: GoogleGenAI["models"]["get"];
  };
}

const REQUEST_TIMEOUT_MS = 60_000;

/**
 * SDK options. SDK 3.x defaults to the `v1` API. On 2026-12-17 JARVIS's requests through
 * it got HTTP 503 for both Gemini 3.x models tried, while the same calls to `v1beta` (the
 * version AI Studio documents) worked. Use v1beta unless GEMINI_API_VERSION says otherwise.
 */
export function geminiClientOptions(env: NodeJS.ProcessEnv, apiKey: string) {
  return {
    apiKey,
    httpOptions: {
      timeout: REQUEST_TIMEOUT_MS,
      apiVersion: env["GEMINI_API_VERSION"]?.trim() || "v1beta",
    },
  };
}

const THINKING_LEVELS = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
} as const;

/**
 * How much Gemini "thinks" before answering. Thinking was most of the 12-16 s reply time on
 * gemini-3.8-flash (default "medium"), so JARVIS asks for "low" unless GEMINI_THINKING_LEVEL
 * says otherwise. "model" sends nothing and leaves the model's own default.
 * Levels per model: https://ai.google.dev/gemini-api/docs/thinking
 */
export function geminiThinkingLevel(env: NodeJS.ProcessEnv): ThinkingLevel | undefined {
  const raw = env["GEMINI_THINKING_LEVEL"]?.trim().toLowerCase() || "low";
  if (raw === "model") return undefined;
  if (Object.hasOwn(THINKING_LEVELS, raw)) return THINKING_LEVELS[raw as keyof typeof THINKING_LEVELS];
  throw new Error(
    `GEMINI_THINKING_LEVEL must be one of ${[...Object.keys(THINKING_LEVELS), "model"].join(", ")} (got "${raw}")`,
  );
}

export function createGeminiAdapter(env: NodeJS.ProcessEnv, client?: GeminiClient): ApiAdapter {
  const apiKey = env["GEMINI_API_KEY"]?.trim();
  const thinkingLevel = geminiThinkingLevel(env);
  const sdk: GeminiClient | undefined =
    client ?? (apiKey ? new GoogleGenAI(geminiClientOptions(env, apiKey)) : undefined);

  function requireClient(): GeminiClient {
    if (!sdk) {
      throw new ProviderError("AUTH", "GEMINI_API_KEY is not set in server/.env", true);
    }
    return sdk;
  }

  return {
    adapter: "gemini",
    kind: "API",

    async *streamChat(request: ChatRequest): AsyncIterable<string> {
      const gemini = requireClient();
      const contents: Content[] = request.messages.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content }],
      }));

      const start = (withThinking: boolean) =>
        gemini.models.generateContentStream({
          model: request.model,
          contents,
          config: {
            ...(request.system ? { systemInstruction: request.system } : {}),
            ...(request.maxOutputTokens ? { maxOutputTokens: request.maxOutputTokens } : {}),
            ...(request.signal ? { abortSignal: request.signal } : {}),
            ...(withThinking && thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
          },
        });

      let stream;
      try {
        try {
          stream = await start(true);
        } catch (error) {
          // A model that does not accept this level answers HTTP 400. Retry once with the
          // model's default rather than failing the chat.
          if (thinkingLevel && statusOf(error) === 400) {
            stream = await start(false);
          } else {
            throw error;
          }
        }
      } catch (error) {
        throw toProviderError(error, request.model);
      }

      try {
        for await (const chunk of stream) {
          const blocked = chunk.promptFeedback?.blockReason;
          if (blocked) {
            throw new ProviderError("BLOCKED", `Gemini refused the request (${blocked})`, false);
          }
          const usage = chunk.usageMetadata;
          if (usage && request.onUsage) {
            request.onUsage({
              ...(usage.promptTokenCount !== undefined ? { inputTokens: usage.promptTokenCount } : {}),
              ...(usage.candidatesTokenCount !== undefined ? { outputTokens: usage.candidatesTokenCount } : {}),
              ...(usage.thoughtsTokenCount !== undefined ? { thinkingTokens: usage.thoughtsTokenCount } : {}),
            });
          }
          const text = chunk.text;
          if (text) {
            yield text;
          }
        }
      } catch (error) {
        throw toProviderError(error, request.model);
      }
    },

    async checkModel(model: string, signal?: AbortSignal): Promise<void> {
      const gemini = requireClient();
      try {
        await gemini.models.get({ model, ...(signal ? { config: { abortSignal: signal } } : {}) });
      } catch (error) {
        throw toProviderError(error, model);
      }
    },
  };
}

/** Translate SDK and network errors into neutral ProviderErrors. */
export function toProviderError(error: unknown, model: string): ProviderError {
  if (error instanceof ProviderError) return error;

  if (error instanceof ApiError || hasStatus(error)) {
    const status = (error as { status: number }).status;
    const message = (error as Error).message ?? "";
    if (status === 401 || status === 403 || /api key/i.test(message)) {
      return new ProviderError("AUTH", "Gemini rejected the API key. Check GEMINI_API_KEY in server/.env.", true, {
        cause: error,
      });
    }
    if (status === 404) {
      return new ProviderError("MODEL_NOT_FOUND", `Gemini has no model named "${model}".`, true, { cause: error });
    }
    if (status === 429) {
      return new ProviderError("RATE_LIMIT", "Gemini's rate limit or daily quota was reached.", true, { cause: error });
    }
    if (status >= 500) {
      return new ProviderError("UNAVAILABLE", `Gemini is unavailable right now (HTTP ${status}).`, true, {
        cause: error,
      });
    }
    return new ProviderError("BAD_REQUEST", `Gemini could not process the request (HTTP ${status}).`, false, {
      cause: error,
    });
  }

  if (error instanceof Error && (error.name === "AbortError" || /timed? ?out/i.test(error.message))) {
    return new ProviderError("TIMEOUT", "Gemini did not answer in time.", true, { cause: error });
  }
  if (error instanceof TypeError || (error instanceof Error && /fetch failed|ENOTFOUND|ECONN/i.test(error.message))) {
    return new ProviderError("UNAVAILABLE", "Could not reach Gemini. Check the internet connection.", true, {
      cause: error,
    });
  }
  return new ProviderError("UNKNOWN", "Gemini failed with an unexpected error.", true, { cause: error });
}

function statusOf(error: unknown): number | undefined {
  return hasStatus(error) ? (error as { status: number }).status : undefined;
}

function hasStatus(error: unknown): boolean {
  return typeof error === "object" && error !== null && typeof (error as { status?: unknown }).status === "number";
}
