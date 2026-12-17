import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import type { Config } from "./config.js";
import type { ConversationService } from "./conversation/service.js";
import type { PrismaClient } from "./db/prisma.js";
import type { DatabaseProbe } from "./db/probe.js";
import { registerAiRoutes } from "./routes/ai.js";
import { registerChatRoute } from "./routes/chat.js";
import { registerConversationRoutes } from "./routes/conversations.js";
import { registerHealthRoute } from "./routes/health.js";

export interface AppDeps {
  config: Pick<Config, "corsOrigins" | "logLevel">;
  probe: DatabaseProbe;
  /** Omit in tests that only exercise /health. */
  conversations?: ConversationService;
  prisma?: PrismaClient;
}

/** Build the Fastify app without listening, so tests can use app.inject(). */
export async function buildApp({ config, probe, conversations, prisma }: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: { level: config.logLevel } });

  const allowed = new Set(config.corsOrigins);
  await app.register(cors, {
    // Requests without an Origin header (curl, PowerShell, same-origin) are allowed;
    // browser requests only from the origins listed in CORS_ORIGINS.
    origin: (origin, callback) => {
      if (!origin || allowed.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  });

  registerHealthRoute(app, probe);
  if (conversations) {
    registerChatRoute(app, conversations);
    registerConversationRoutes(app, conversations);
  }
  if (prisma) {
    registerAiRoutes(app, prisma);
  }
  return app;
}
