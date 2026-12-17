import type { ChatEvent, ConversationDetail, ConversationSummary, MessageDto } from "@jarvis/shared";
import { resolveRole, streamWithFallback } from "../ai/roles.js";
import type { PrismaClient } from "../db/prisma.js";
import type { AdapterRegistry } from "../providers/index.js";
import { ProviderError, type ChatTurn, type ChatUsage } from "../providers/types.js";
import { ensureOwner } from "./owner.js";
import { CONVERSATION_SYSTEM_PROMPT, HISTORY_LIMIT, titleFrom } from "./prompts.js";

export class NotFoundError extends Error {
  override name = "NotFoundError";
}

export interface SendInput {
  conversationId?: string | undefined;
  content: string;
  inputMode: "TEXT" | "VOICE";
  signal?: AbortSignal;
}

type MessageRow = {
  id: string;
  conversationId: string;
  role: "USER" | "ASSISTANT" | "SYSTEM";
  inputMode: "TEXT" | "VOICE";
  content: string;
  providerId: string | null;
  modelName: string | null;
  error: string | null;
  createdAt: Date;
};

export function toMessageDto(row: MessageRow): MessageDto {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

/** Minimal logger shape (Fastify's pino logger fits). */
export interface Logger {
  warn(obj: object, msg: string): void;
  info?(obj: object, msg: string): void;
}

const silent: Logger = { warn: () => {} };

export class ConversationService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly adapters: AdapterRegistry,
    private readonly log: Logger = silent,
  ) {}

  async list(): Promise<ConversationSummary[]> {
    const owner = await ensureOwner(this.prisma);
    const rows = await this.prisma.conversation.findMany({
      where: { userId: owner },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  async get(id: string): Promise<ConversationDetail> {
    const owner = await ensureOwner(this.prisma);
    const row = await this.prisma.conversation.findFirst({
      where: { id, userId: owner },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!row) throw new NotFoundError("Conversation not found");
    return {
      id: row.id,
      title: row.title,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      messages: row.messages.map(toMessageDto),
    };
  }

  /**
   * Save the user's message, stream the reply from the CONVERSATION role, save the reply.
   * Yields ChatEvents for the SSE route. Never throws for provider failures: they become
   * an `error` event and are stored on the assistant message.
   */
  async *send(input: SendInput): AsyncGenerator<ChatEvent, void, void> {
    const owner = await ensureOwner(this.prisma);

    let conversationId = input.conversationId;
    if (conversationId) {
      const exists = await this.prisma.conversation.findFirst({ where: { id: conversationId, userId: owner } });
      if (!exists) throw new NotFoundError("Conversation not found");
    } else {
      const created = await this.prisma.conversation.create({
        data: { userId: owner, title: titleFrom(input.content) },
      });
      conversationId = created.id;
    }

    const userMessage = await this.prisma.message.create({
      data: { conversationId, role: "USER", inputMode: input.inputMode, content: input.content },
    });
    await this.prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    yield { type: "start", conversationId, userMessageId: userMessage.id };

    const history = await this.prisma.message.findMany({
      where: { conversationId, role: { in: ["USER", "ASSISTANT"] }, error: null },
      orderBy: { createdAt: "desc" },
      take: HISTORY_LIMIT,
    });
    const messages: ChatTurn[] = history
      .reverse()
      .filter((m) => m.content.length > 0)
      .map((m) => ({ role: m.role === "ASSISTANT" ? "assistant" : "user", content: m.content }));

    let text = "";
    let providerId: string | null = null;
    let modelName: string | null = null;
    // Timings for the server log: how long until the first words, and the whole reply.
    const startedAt = performance.now();
    let modelStartedAt = startedAt;
    let firstTextMs: number | undefined;
    let usage: ChatUsage = {};
    try {
      const candidates = await resolveRole(this.prisma, this.adapters, "CONVERSATION");
      for await (const event of streamWithFallback(candidates, {
        system: CONVERSATION_SYSTEM_PROMPT,
        messages,
        ...(input.signal ? { signal: input.signal } : {}),
        onUsage: (reported) => {
          usage = reported;
        },
      })) {
        if (event.type === "fallback") {
          this.log.warn(
            {
              providerId: event.fromProviderId,
              model: event.fromModelName,
              reason: event.reason,
              cause: describeCause(event.error?.cause),
            },
            "AI model failed, falling back to the next one",
          );
          // The provider's own error stays in the server log; the browser gets the neutral reason.
          const { error: _error, ...forClient } = event;
          yield forClient;
          continue;
        } else if (event.type === "model") {
          providerId = event.providerId;
          modelName = event.modelName;
          modelStartedAt = performance.now();
          usage = {};
        } else if (event.type === "delta") {
          if (firstTextMs === undefined) firstTextMs = Math.round(performance.now() - modelStartedAt);
          text += event.text;
        }
        yield event;
      }
    } catch (error) {
      const providerError =
        error instanceof ProviderError ? error : new ProviderError("UNKNOWN", "Unexpected error", false, { cause: error });
      this.log.warn(
        { code: providerError.code, providerId, model: modelName, cause: describeCause(providerError.cause) },
        `AI reply failed: ${providerError.message}`,
      );
      const saved =
        text.length > 0
          ? await this.prisma.message.create({
              data: {
                conversationId,
                role: "ASSISTANT",
                inputMode: "TEXT",
                content: text,
                providerId,
                modelName,
                error: `${providerError.code}: ${providerError.message}`,
              },
            })
          : null;
      yield { type: "error", code: providerError.code, message: providerError.message, assistantMessageId: saved?.id ?? null };
      return;
    }

    this.log.info?.(
      {
        providerId,
        model: modelName,
        firstTextMs,
        totalMs: Math.round(performance.now() - startedAt),
        ...usage,
      },
      "AI reply finished",
    );
    const assistant = await this.prisma.message.create({
      data: { conversationId, role: "ASSISTANT", inputMode: "TEXT", content: text, providerId, modelName },
    });
    await this.prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    yield { type: "done", assistantMessageId: assistant.id };
  }
}

/** The underlying error, shortened, for the server log. Provider errors do not contain keys. */
function describeCause(cause: unknown): string | undefined {
  if (!cause) return undefined;
  const status = (cause as { status?: unknown }).status;
  const message = cause instanceof Error ? cause.message : String(cause);
  const text = `${typeof status === "number" ? `HTTP ${status}: ` : ""}${message}`;
  return text.replace(/AIza[0-9A-Za-z_-]{10,}/g, "[key]").slice(0, 500);
}
