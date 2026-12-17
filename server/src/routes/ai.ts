import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "../db/prisma.js";

/** GET /api/ai/registry: providers, models and role assignments (read-only until Settings, M2). */
export function registerAiRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  app.get("/api/ai/registry", async () => {
    const [providers, assignments] = await Promise.all([
      prisma.provider.findMany({ include: { models: true }, orderBy: { id: "asc" } }),
      prisma.roleAssignment.findMany({
        include: { model: true },
        orderBy: [{ role: "asc" }, { position: "asc" }],
      }),
    ]);
    return {
      providers: providers.map((p) => ({
        id: p.id,
        displayName: p.displayName,
        adapter: p.adapter,
        kind: p.kind,
        enabled: p.enabled,
        models: p.models.map((m) => ({
          name: m.name,
          capabilities: m.capabilities,
          contextTokens: m.contextTokens,
          requestsPerMinute: m.requestsPerMinute,
          requestsPerDay: m.requestsPerDay,
          enabled: m.enabled,
        })),
      })),
      roles: assignments.map((a) => ({
        role: a.role,
        position: a.position,
        providerId: a.model.providerId,
        modelName: a.model.name,
      })),
    };
  });
}
