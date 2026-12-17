import { networkInterfaces } from "node:os";
import { configureNetwork } from "./net.js";
import { buildApp } from "./app.js";
import { ConfigError, loadConfig } from "./config.js";
import { createPrismaClient } from "./db/prisma.js";
import { prismaProbe } from "./db/probe.js";
import { ConversationService } from "./conversation/service.js";
import { AdapterRegistry, ensureDefaultRegistry } from "./providers/index.js";

// Secrets live in server/.env only. Load it when present; otherwise use the environment.
try {
  process.loadEnvFile(".env");
} catch {
  // no .env file
}

configureNetwork();

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }

  const prisma = createPrismaClient(config.databaseUrl);
  const adapters = new AdapterRegistry(process.env);
  let app: Awaited<ReturnType<typeof buildApp>>;
  const conversations = new ConversationService(prisma, adapters, {
    warn: (obj, msg) => app.log.warn(obj, msg),
    info: (obj, msg) => app.log.info(obj, msg),
  });
  app = await buildApp({ config, probe: prismaProbe(prisma), conversations, prisma });

  try {
    const registered = await ensureDefaultRegistry(prisma, process.env);
    if (registered) app.log.info(registered);
  } catch (error) {
    app.log.warn({ err: error }, "could not set up the default AI registry (is the database running?)");
  }

  const shutdown = async (signal: string) => {
    app.log.info(`${signal} received, shutting down`);
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ host: config.host, port: config.port });
  for (const address of lanAddresses()) {
    app.log.info(`reachable on the LAN at http://${address}:${config.port}/health`);
  }
}

function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === "IPv4" && !net.internal)
    .map((net) => net!.address);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
