import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// On your PC, load server/.env so the database integration tests run (against a
// separate <name>_test database, never your real data). In CI, DATABASE_URL comes
// from the workflow instead.
try {
  process.loadEnvFile(fileURLToPath(new URL(".env", import.meta.url)));
} catch {
  // no server/.env: integration tests are skipped unless DATABASE_URL is set
}

export default defineConfig({
  test: {
    name: "server",
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    // Integration tests share one test database, so run files one at a time.
    fileParallelism: false,
  },
});
