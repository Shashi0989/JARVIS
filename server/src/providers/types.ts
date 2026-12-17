import type { ProviderErrorCode } from "@jarvis/shared";

/**
 * The one interface every API provider implements. Prompts and messages are written
 * once in this neutral shape; each adapter translates them to its provider's API.
 * Only files in this folder may import a provider SDK or name a provider.
 */
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  /** The provider's model name, from the capability registry (database). */
  model: string;
  system?: string;
  messages: ChatTurn[];
  maxOutputTokens?: number;
  signal?: AbortSignal;
  /** Called with token counts when the provider reports them (for the server log). */
  onUsage?: (usage: ChatUsage) => void;
}

export interface ChatUsage {
  inputTokens?: number;
  outputTokens?: number;
  /** Hidden "thinking" tokens spent before the answer, where the model thinks. */
  thinkingTokens?: number;
}

export interface ApiAdapter {
  /** Adapter name, matching Provider.adapter in the database. */
  readonly adapter: string;
  readonly kind: "API";
  /** Stream the reply as text chunks. Throws ProviderError on failure. */
  streamChat(request: ChatRequest): AsyncIterable<string>;
  /** Resolve if the model exists and the key works; throw ProviderError otherwise. */
  checkModel(model: string, signal?: AbortSignal): Promise<void>;
}

/** Neutral provider failure. `retryable` means another model may succeed where this one failed. */
export class ProviderError extends Error {
  override name = "ProviderError";
  constructor(
    readonly code: ProviderErrorCode,
    message: string,
    readonly retryable: boolean,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

/** Builds an adapter from the environment (keys live in server/.env only). */
export type AdapterFactory = (env: NodeJS.ProcessEnv) => ApiAdapter;
