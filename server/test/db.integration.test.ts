import { afterAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../src/db/prisma.js";

// Runs only when a real database is configured (your PC with server/.env loaded, or CI).
const url = process.env["DATABASE_URL"];

describe.skipIf(!url)("database (integration)", () => {
  const prisma = createPrismaClient(url ?? "");

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("stores a conversation with text and voice messages, then deletes it", async () => {
    const user = await prisma.user.create({
      data: {
        displayName: "integration-test",
        conversations: {
          create: {
            title: "test",
            messages: {
              create: [
                { role: "USER", inputMode: "TEXT", content: "hello" },
                { role: "USER", inputMode: "VOICE", content: "and by voice" },
              ],
            },
          },
        },
      },
      include: { conversations: { include: { messages: { orderBy: { createdAt: "asc" } } } } },
    });

    try {
      const modes = user.conversations[0]?.messages.map((m) => m.inputMode).sort();
      expect(modes).toEqual(["TEXT", "VOICE"]);
    } finally {
      // Cascade removes the conversation and its messages.
      await prisma.user.delete({ where: { id: user.id } });
    }
    expect(await prisma.message.count({ where: { content: "and by voice" } })).toBe(0);
  });
});
