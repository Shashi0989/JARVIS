import type { AiRole } from "@jarvis/shared";
import type { PrismaClient } from "../db/prisma.js";
import type { AdapterRegistry } from "../providers/index.js";
import { ProviderError, type ApiAdapter, type ChatRequest } from "../providers/types.js";

export interface Candidate {
  providerId: string;
  modelName: string;
  adapter: ApiAdapter;
}

/** The enabled models assigned to a role, in fallback order, with their adapters. */
export async function resolveRole(prisma: PrismaClient, adapters: AdapterRegistry, role: AiRole): Promise<Candidate[]> {
  const rows = await prisma.roleAssignment.findMany({
    where: { role, model: { enabled: true, provider: { enabled: true, kind: "API" } } },
    orderBy: { position: "asc" },
    include: { model: { include: { provider: true } } },
  });
  const candidates: Candidate[] = [];
  for (const row of rows) {
    const adapter = adapters.get(row.model.provider.adapter);
    if (adapter) {
      candidates.push({ providerId: row.model.providerId, modelName: row.model.name, adapter });
    }
  }
  return candidates;
}

export type RoleStreamEvent =
  | { type: "model"; providerId: string; modelName: string }
  | { type: "fallback"; fromProviderId: string; fromModelName: string; reason: string; error?: ProviderError }
  | { type: "delta"; text: string };

/**
 * Stream a reply from the first candidate that works. If a candidate fails with a
 * retryable error before producing any text, the next one takes over and the switch is
 * reported. Once text has streamed, a failure is final (switching would mix two answers).
 */
export async function* streamWithFallback(
  candidates: Candidate[],
  request: Omit<ChatRequest, "model">,
): AsyncGenerator<RoleStreamEvent, void, void> {
  if (candidates.length === 0) {
    throw new ProviderError("NO_PROVIDER", "No AI model is assigned to this role. Set GEMINI_MODEL in server/.env.", false);
  }

  let lastError: ProviderError | undefined;
  for (const [index, candidate] of candidates.entries()) {
    if (lastError) {
      const previous = candidates[index - 1]!;
      yield {
        type: "fallback",
        fromProviderId: previous.providerId,
        fromModelName: previous.modelName,
        reason: lastError.message,
        error: lastError,
      };
    }
    yield { type: "model", providerId: candidate.providerId, modelName: candidate.modelName };

    let produced = false;
    try {
      for await (const text of candidate.adapter.streamChat({ ...request, model: candidate.modelName })) {
        produced = true;
        yield { type: "delta", text };
      }
      return;
    } catch (error) {
      const providerError =
        error instanceof ProviderError
          ? error
          : new ProviderError("UNKNOWN", error instanceof Error ? error.message : String(error), true, {
              cause: error,
            });
      if (produced || !providerError.retryable || request.signal?.aborted) {
        throw providerError;
      }
      lastError = providerError;
    }
  }
  throw lastError!;
}
