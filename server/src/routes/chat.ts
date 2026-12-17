import { ApiErrorBody, ChatEvent, SendMessageRequest } from "@jarvis/shared";
import type { FastifyInstance } from "fastify";
import { NotFoundError, type ConversationService } from "../conversation/service.js";

/** POST /api/chat: send a message and stream the reply as Server-Sent Events. */
export function registerChatRoute(app: FastifyInstance, conversations: ConversationService): void {
  app.post("/api/chat", async (request, reply) => {
    const parsed = SendMessageRequest.safeParse(request.body);
    if (!parsed.success) {
      const body: ApiErrorBody = {
        error: "BAD_REQUEST",
        message: parsed.error.issues.map((issue) => issue.message).join("; "),
      };
      return reply.code(400).send(body);
    }

    // Stop generating if the client goes away (closed tab, tapped Stop). Listen on the
    // response, not the request: the request's "close" fires as soon as its body is read.
    const abort = new AbortController();
    reply.raw.on("close", () => {
      if (!reply.raw.writableFinished) abort.abort();
    });

    const events = conversations.send({ ...parsed.data, signal: abort.signal });

    // Read the first event before committing to a stream, so "conversation not found"
    // is a normal 404 instead of an event.
    let first: IteratorResult<ChatEvent, void>;
    try {
      first = await events.next();
    } catch (error) {
      if (error instanceof NotFoundError) {
        const body: ApiErrorBody = { error: "NOT_FOUND", message: error.message };
        return reply.code(404).send(body);
      }
      throw error;
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      ...(reply.getHeaders() as Record<string, string>), // keeps CORS headers
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });

    const write = (event: ChatEvent) => {
      reply.raw.write(`data: ${JSON.stringify(ChatEvent.parse(event))}\n\n`);
    };

    try {
      if (!first.done) write(first.value);
      for await (const event of events) {
        write(event);
      }
    } catch (error) {
      request.log.error({ err: error }, "chat stream failed");
      write({ type: "error", code: "UNKNOWN", message: "The server hit an unexpected error.", assistantMessageId: null });
    } finally {
      reply.raw.end();
    }
  });
}
