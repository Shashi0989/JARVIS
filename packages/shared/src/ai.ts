import { z } from "zod";

/**
 * AI roles. Each role is filled by whichever configured model the user assigns,
 * with an ordered fallback list. No feature depends on a specific model.
 */
export const AiRole = z.enum(["CONVERSATION", "ROUTER", "PLANNER", "SUMMARISER", "EMBEDDER"]);
export type AiRole = z.infer<typeof AiRole>;

/** What a model can do. The router matches a task's needs against these. */
export const Capability = z.enum([
  "TEXT",
  "STREAMING",
  "TOOL_CALLING",
  "JSON_OUTPUT",
  "VISION",
  "AUDIO",
  "WEB_GROUNDING",
]);
export type Capability = z.infer<typeof Capability>;

/** api adapters call a provider from the backend; handoff adapters open another app with a prompt. */
export const AdapterKind = z.enum(["API", "HANDOFF"]);
export type AdapterKind = z.infer<typeof AdapterKind>;

/** Provider failures, translated by each adapter into these neutral codes. */
export const ProviderErrorCode = z.enum([
  "AUTH", // bad or missing key
  "RATE_LIMIT", // quota or rate limit reached
  "UNAVAILABLE", // provider down, overloaded or unreachable
  "TIMEOUT",
  "MODEL_NOT_FOUND",
  "BLOCKED", // the provider refused the content
  "BAD_REQUEST",
  "NO_PROVIDER", // nothing is configured for the role
  "UNKNOWN",
]);
export type ProviderErrorCode = z.infer<typeof ProviderErrorCode>;
