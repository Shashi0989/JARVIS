import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resetDatabase, testDatabaseUrl, testPrisma } from "./helpers/db.js";

describe.skipIf(!testDatabaseUrl())("database (integration)", () => {
  const prisma = testDatabaseUrl() ? testPrisma() : undefined!;

  beforeAll(async () => {
    await resetDatabase(prisma);
  });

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

    const modes = user.conversations[0]?.messages.map((m) => m.inputMode).sort();
    expect(modes).toEqual(["TEXT", "VOICE"]);

    // Cascade removes the conversation and its messages.
    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.message.count({ where: { content: "and by voice" } })).toBe(0);
  });
});
