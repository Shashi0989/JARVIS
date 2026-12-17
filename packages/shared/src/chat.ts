import { z } from "zod";
import { ProviderErrorCode } from "./ai.js";
import { InputMode, MessageRole } from "./enums.js";

export const MAX_MESSAGE_LENGTH = 20_000;

/** POST /api/chat */
export const SendMessageRequest = z.object({
  /** Omit to start a new conversation. */
  conversationId: z.uuid().optional(),
  content: z.string().trim().min(1, "Message is empty").max(MAX_MESSAGE_LENGTH),
  inputMode: InputMode.default("TEXT"),
});
export type SendMessageRequest = z.input<typeof SendMessageRequest>;

export const MessageDto = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  role: MessageRole,
  inputMode: InputMode,
  content: z.string(),
  providerId: z.string().nullable(),
  modelName: z.string().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
});
export type MessageDto = z.infer<typeof MessageDto>;

export const ConversationSummary = z.object({
  id: z.uuid(),
  title: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ConversationSummary = z.infer<typeof ConversationSummary>;

export const ConversationDetail = ConversationSummary.extend({
  messages: z.array(MessageDto),
});
export type ConversationDetail = z.infer<typeof ConversationDetail>;

export const ConversationList = z.object({ conversations: z.array(ConversationSummary) });
export type ConversationList = z.infer<typeof ConversationList>;

/**
 * Server-Sent Events from POST /api/chat, one JSON object per `data:` line.
 * start → (fallback)* → delta* → done | error
 */
export const ChatEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("start"),
    conversationId: z.uuid(),
    userMessageId: z.uuid(),
  }),
  z.object({
    type: z.literal("model"),
    providerId: z.string(),
    modelName: z.string(),
  }),
  z.object({
    type: z.literal("fallback"),
    fromProviderId: z.string(),
    fromModelName: z.string(),
    reason: z.string(),
  }),
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("done"), assistantMessageId: z.uuid() }),
  z.object({
    type: z.literal("error"),
    code: ProviderErrorCode,
    message: z.string(),
    assistantMessageId: z.uuid().nullable(),
  }),
]);
export type ChatEvent = z.infer<typeof ChatEvent>;

/** Error body for non-streaming failures (validation, not found). */
export const ApiErrorBody = z.object({ error: z.string(), message: z.string() });
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;
