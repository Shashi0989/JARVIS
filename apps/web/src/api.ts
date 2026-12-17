import {
  ApiErrorBody,
  ChatEvent,
  ConversationDetail,
  ConversationList,
  HealthResponse,
  type SendMessageRequest,
} from "@jarvis/shared";
import { apiBaseUrl } from "./config.js";

const base = apiBaseUrl();

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function getJson<T>(path: string, schema: { parse(value: unknown): T }): Promise<T> {
  const response = await fetch(`${base}${path}`);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = ApiErrorBody.safeParse(body);
    throw new ApiError(response.status, parsed.success ? parsed.data.message : `HTTP ${response.status}`);
  }
  return schema.parse(body);
}

export const api = {
  health: async () => {
    const response = await fetch(`${base}/health`);
    return HealthResponse.parse(await response.json());
  },
  conversations: () => getJson("/api/conversations", ConversationList),
  conversation: (id: string) => getJson(`/api/conversations/${id}`, ConversationDetail),

  /** Send a message and yield the reply's events as they stream in. */
  async *chat(request: SendMessageRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "text/event-stream" },
      body: JSON.stringify(request),
      signal,
    });
    if (!response.ok || !response.body) {
      const body: unknown = await response.json().catch(() => null);
      const parsed = ApiErrorBody.safeParse(body);
      throw new ApiError(response.status, parsed.success ? parsed.data.message : `HTTP ${response.status}`);
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let boundary: number;
      while ((boundary = buffer.indexOf("\n\n")) >= 0) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const data = block
          .split("\n")
          .filter((line) => line.startsWith("data: "))
          .map((line) => line.slice(6))
          .join("\n");
        if (data) yield ChatEvent.parse(JSON.parse(data));
      }
    }
  },
};
