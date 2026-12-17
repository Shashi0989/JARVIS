import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// On your PC, load server/.env so the database integration test runs against
// local PostgreSQL. In CI, DATABASE_URL comes from the workflow instead.
try {
  process.loadEnvFile(fileURLToPath(new URL(".env", import.meta.url)));
} catch {
  // no server/.env: the integration test is skipped unless DATABASE_URL is set
}

export default defineConfig({
  test: {
    name: "server",
    include: ["test/**/*.test.ts"],
  },
});
