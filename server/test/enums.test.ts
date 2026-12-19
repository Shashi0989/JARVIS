import { AdapterKind, AiRole, Capability, InputMode, MessageRole } from "@jarvis/shared";
import { describe, expect, it } from "vitest";
import * as db from "../src/generated/prisma/enums.js";

// The brief: states live in one shared enum used by schema, server and UI.
describe("shared enums match the Prisma schema", () => {
  const pairs = [
    ["InputMode", db.InputMode, InputMode.options],
    ["MessageRole", db.MessageRole, MessageRole.options],
    ["AiRole", db.AiRole, AiRole.options],
    ["Capability", db.Capability, Capability.options],
    ["AdapterKind", db.AdapterKind, AdapterKind.options],
  ] as const;

  for (const [name, prismaEnum, sharedOptions] of pairs) {
    it(name, () => {
      expect(Object.values(prismaEnum).sort()).toEqual([...sharedOptions].sort());
    });
  }
});
