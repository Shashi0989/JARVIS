import type { ApiErrorBody, ConversationDetail, ConversationList } from "@jarvis/shared";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { NotFoundError, type ConversationService } from "../conversation/service.js";

const IdParams = z.object({ id: z.uuid() });

export function registerConversationRoutes(app: FastifyInstance, conversations: ConversationService): void {
  app.get("/api/conversations", async (): Promise<ConversationList> => {
    return { conversations: await conversations.list() };
  });

  app.get("/api/conversations/:id", async (request, reply) => {
    const params = IdParams.safeParse(request.params);
    if (!params.success) {
      const body: ApiErrorBody = { error: "BAD_REQUEST", message: "Conversation id must be a UUID" };
      return reply.code(400).send(body);
    }
    try {
      const detail: ConversationDetail = await conversations.get(params.data.id);
      return detail;
    } catch (error) {
      if (error instanceof NotFoundError) {
        const body: ApiErrorBody = { error: "NOT_FOUND", message: error.message };
        return reply.code(404).send(body);
      }
      throw error;
    }
  });
}
