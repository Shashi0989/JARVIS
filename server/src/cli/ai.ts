/**
 * Manage which AI models fill each role, until the Settings screen exists (Milestone 2).
 *
 *   npm run ai -- list
 *   npm run ai -- add CONVERSATION gemini gemini-3.5-flash     (appends as a fallback)
 *   npm run ai -- remove CONVERSATION gemini-3.5-flash
 *
 * `add` first asks the provider whether the model exists, so a typo never gets saved.
 */
import { AiRole } from "@jarvis/shared";
import { createPrismaClient } from "../db/prisma.js";
import { AdapterRegistry, adapterFactories, defaultCapabilities } from "../providers/index.js";
import { ProviderError } from "../providers/types.js";
import { configureNetwork } from "../net.js";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env
}

configureNetwork();

const [command, ...args] = process.argv.slice(2);
const url = process.env["DATABASE_URL"];
if (!url) {
  console.error("DATABASE_URL is not set (server/.env)");
  process.exit(1);
}
const prisma = createPrismaClient(url);

async function list(): Promise<void> {
  const rows = await prisma.roleAssignment.findMany({
    include: { model: { include: { provider: true } } },
    orderBy: [{ role: "asc" }, { position: "asc" }],
  });
  if (rows.length === 0) {
    console.log("No roles assigned yet.");
    return;
  }
  for (const row of rows) {
    const flags = [!row.model.enabled && "model disabled", !row.model.provider.enabled && "provider disabled"]
      .filter(Boolean)
      .join(", ");
    console.log(
      `${row.role.padEnd(13)} ${String(row.position + 1)}. ${row.model.providerId}/${row.model.name}` +
        (row.position === 0 ? "  (first choice)" : "  (fallback)") +
        (flags ? `  [${flags}]` : ""),
    );
  }
}

async function add(roleArg: string | undefined, providerId: string | undefined, modelName: string | undefined) {
  const role = AiRole.parse(roleArg?.toUpperCase());
  if (!providerId || !modelName) throw new Error("usage: add <ROLE> <provider> <model>");
  if (!adapterFactories[providerId]) {
    throw new Error(`No adapter named "${providerId}". Known: ${Object.keys(adapterFactories).join(", ")}`);
  }

  const adapter = new AdapterRegistry(process.env).get(providerId)!;
  process.stdout.write(`Checking that ${providerId} has a model named ${modelName}... `);
  await adapter.checkModel(modelName);
  console.log("yes.");

  const provider = await prisma.provider.upsert({
    where: { id: providerId },
    update: {},
    create: { id: providerId, displayName: providerId, adapter: providerId, kind: "API" },
  });
  const model = await prisma.aiModel.upsert({
    where: { providerId_name: { providerId: provider.id, name: modelName } },
    update: { enabled: true },
    create: {
      providerId: provider.id,
      name: modelName,
      capabilities: [...(defaultCapabilities[providerId] ?? ["TEXT"])],
    },
  });
  const existing = await prisma.roleAssignment.findFirst({ where: { role, modelId: model.id } });
  if (existing) {
    console.log(`${providerId}/${modelName} already fills ${role} at position ${existing.position + 1}.`);
    return;
  }
  const last = await prisma.roleAssignment.findFirst({ where: { role }, orderBy: { position: "desc" } });
  await prisma.roleAssignment.create({ data: { role, position: (last?.position ?? -1) + 1, modelId: model.id } });
  console.log(`Added ${providerId}/${modelName} to ${role}.`);
}

async function remove(roleArg: string | undefined, modelName: string | undefined) {
  const role = AiRole.parse(roleArg?.toUpperCase());
  if (!modelName) throw new Error("usage: remove <ROLE> <model>");
  const rows = await prisma.roleAssignment.findMany({
    where: { role },
    include: { model: true },
    orderBy: { position: "asc" },
  });
  const target = rows.find((row) => row.model.name === modelName);
  if (!target) throw new Error(`${modelName} does not fill ${role}.`);
  // Remove and close the gap so positions stay 0, 1, 2...
  await prisma.$transaction(async (tx) => {
    await tx.roleAssignment.delete({ where: { role_position: { role, position: target.position } } });
    for (const row of rows.filter((r) => r.position > target.position)) {
      await tx.roleAssignment.update({
        where: { role_position: { role, position: row.position } },
        data: { position: row.position - 1 },
      });
    }
  });
  console.log(`Removed ${modelName} from ${role}.`);
}

try {
  if (command === "list" || !command) await list();
  else if (command === "add") await add(args[0], args[1], args[2]);
  else if (command === "remove") await remove(args[0], args[1]);
  else throw new Error(`Unknown command "${command}". Use list, add or remove.`);
  if (command === "add" || command === "remove") await list();
} catch (error) {
  console.error(error instanceof ProviderError ? `${error.code}: ${error.message}` : (error as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
