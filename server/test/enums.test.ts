import { InputMode, MessageRole } from "@jarvis/shared";
import { describe, expect, it } from "vitest";
import * as db from "../src/generated/prisma/enums.js";

// The brief: states live in one shared enum used by schema, server and UI.
describe("shared enums match the Prisma schema", () => {
  it("InputMode", () => {
    expect(Object.values(db.InputMode).sort()).toEqual([...InputMode.options].sort());
  });

  it("MessageRole", () => {
    expect(Object.values(db.MessageRole).sort()).toEqual([...MessageRole.options].sort());
  });
});
