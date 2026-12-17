import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { testDatabaseUrl } from "./helpers/db.js";

/** Create and migrate the separate test database when a database is configured. */
export default async function setup(): Promise<void> {
  const mainUrl = process.env["DATABASE_URL"];
  const testUrl = testDatabaseUrl();
  if (!mainUrl || !testUrl) return;

  const testName = new URL(testUrl).pathname.slice(1);
  const client = new pg.Client({ connectionString: mainUrl });
  await client.connect();
  try {
    const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [testName]);
    if (exists.rowCount === 0) {
      // Name is derived from DATABASE_URL, not user input; quote it as an identifier.
      await client.query(`CREATE DATABASE "${testName.replace(/"/g, '""')}"`);
    }
  } finally {
    await client.end();
  }

  execSync("npx prisma migrate deploy", {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "pipe",
  });
}
