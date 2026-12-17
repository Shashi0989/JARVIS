import { createPrismaClient, type PrismaClient } from "../../src/db/prisma.js";

/**
 * Integration tests never touch your real data: they use a separate database,
 * <your database name>_test, on the same server. test/global-setup.ts creates and
 * migrates it. Returns undefined when no DATABASE_URL is configured.
 */
export function testDatabaseUrl(): string | undefined {
  const url = process.env["DATABASE_URL"];
  if (!url) return undefined;
  const parsed = new URL(url);
  const name = parsed.pathname.replace(/^\//, "") || "jarvis";
  parsed.pathname = `/${name.endsWith("_test") ? name : `${name}_test`}`;
  return parsed.toString();
}

export function testPrisma(): PrismaClient {
  const url = testDatabaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  return createPrismaClient(url);
}

/** Empty every table. The test database is disposable. */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "RoleAssignment", "AiModel", "Provider", "Message", "Conversation", "User" CASCADE',
  );
}
