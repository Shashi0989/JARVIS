import { z } from "zod";

/**
 * Single source of truth for enums used by the database schema, server and UI.
 * server/prisma/schema.prisma must declare the same values; a test checks this.
 */

/** How a message entered the conversation. */
export const InputMode = z.enum(["TEXT", "VOICE"]);
export type InputMode = z.infer<typeof InputMode>;

/** Who wrote a message. */
export const MessageRole = z.enum(["USER", "ASSISTANT", "SYSTEM"]);
export type MessageRole = z.infer<typeof MessageRole>;

/**
 * Task lifecycle from the brief. Not stored in the database until Milestone 7,
 * but defined here now so every layer uses the same names from day one.
 */
export const TaskStatus = z.enum([
  "CREATED",
  "PLANNING",
  "QUEUED",
  "RUNNING",
  "WAITING_FOR_APPROVAL",
  "VERIFYING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
  "PAUSED",
]);
export type TaskStatus = z.infer<typeof TaskStatus>;
