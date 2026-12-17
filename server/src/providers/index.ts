import type { Capability } from "@jarvis/shared";
import type { PrismaClient } from "../db/prisma.js";
import { createGeminiAdapter, GEMINI_DEFAULT_CAPABILITIES } from "./gemini.js";
import { createMockAdapter } from "./mock.js";
import type { AdapterFactory, ApiAdapter } from "./types.js";

/** Every adapter file is listed here and nowhere else. Adding a provider = one file + one line. */
export const adapterFactories: Record<string, AdapterFactory> = {
  gemini: (env) => createGeminiAdapter(env),
  mock: () => createMockAdapter(),
};

/** Capabilities a newly registered model starts with, per adapter. Editable data afterwards. */
export const defaultCapabilities: Record<string, readonly Capability[]> = {
  gemini: GEMINI_DEFAULT_CAPABILITIES,
  mock: ["TEXT", "STREAMING"],
};

/** Lazily builds and caches adapters by name. */
export class AdapterRegistry {
  private readonly cache = new Map<string, ApiAdapter>();

  constructor(
    private readonly env: NodeJS.ProcessEnv,
    private readonly factories: Record<string, AdapterFactory> = adapterFactories,
  ) {}

  get(adapter: string): ApiAdapter | undefined {
    const cached = this.cache.get(adapter);
    if (cached) return cached;
    const factory = this.factories[adapter];
    if (!factory) return undefined;
    const built = factory(this.env);
    this.cache.set(adapter, built);
    return built;
  }
}

/**
 * First run only: if the CONVERSATION role has no model yet and GEMINI_MODEL is set,
 * register Gemini and that model and assign it. Never overwrites existing configuration;
 * after this, providers and roles are data edited through the API/Settings.
 */
export async function ensureDefaultRegistry(prisma: PrismaClient, env: NodeJS.ProcessEnv): Promise<string | null> {
  const model = env["GEMINI_MODEL"]?.trim();
  if (!model) return null;
  const existing = await prisma.roleAssignment.count({ where: { role: "CONVERSATION" } });
  if (existing > 0) return null;

  await prisma.provider.upsert({
    where: { id: "gemini" },
    update: {},
    create: { id: "gemini", displayName: "Google Gemini", adapter: "gemini", kind: "API" },
  });
  const aiModel = await prisma.aiModel.upsert({
    where: { providerId_name: { providerId: "gemini", name: model } },
    update: {},
    create: { providerId: "gemini", name: model, capabilities: [...GEMINI_DEFAULT_CAPABILITIES] },
  });
  await prisma.roleAssignment.create({ data: { role: "CONVERSATION", position: 0, modelId: aiModel.id } });
  return `registered gemini/${model} for the CONVERSATION role`;
}
