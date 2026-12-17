import { defineConfig } from "prisma/config";

// Prisma 7 does not read .env by itself. Load server/.env when it exists;
// in CI the variables come from the environment instead.
try {
  process.loadEnvFile(".env");
} catch {
  // no .env file: rely on the environment
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // `prisma generate` does not need a database, so a placeholder is fine there.
    url: process.env["DATABASE_URL"] ?? "postgresql://placeholder@localhost:5432/placeholder",
  },
});
