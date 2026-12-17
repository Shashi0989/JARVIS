import { describe, expect, it } from "vitest";
import { ChatEvent, SendMessageRequest } from "./chat.js";

describe("SendMessageRequest", () => {
  it("defaults the input mode to TEXT and trims content", () => {
    const parsed = SendMessageRequest.parse({ content: "  hello  " });
    expect(parsed).toEqual({ content: "hello", inputMode: "TEXT" });
  });

  it("rejects an empty message", () => {
    expect(SendMessageRequest.safeParse({ content: "   " }).success).toBe(false);
  });

  it("rejects a conversation id that is not a UUID", () => {
    expect(SendMessageRequest.safeParse({ content: "hi", conversationId: "abc" }).success).toBe(false);
  });
});

describe("ChatEvent", () => {
  it("parses an error event", () => {
    const event = ChatEvent.parse({ type: "error", code: "AUTH", message: "bad key", assistantMessageId: null });
    expect(event.type).toBe("error");
  });
});
