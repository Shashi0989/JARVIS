# Decision log

Format: date, decision, alternatives considered, reason, how to revisit.
The architecture table in the project brief is the baseline; entries here record
choices made while building and any change to the brief.

---

## 2026-12-17: Prisma 7.10.1, not Prisma 8

- **Decision:** pin `prisma`, `@prisma/client` and `@prisma/adapter-pg` at 7.10.1.
- **Alternatives:** Prisma 8 (npm `latest` tag points at 8.0.0-rc.43); Prisma 6.
- **Reason:** 8 is still a release candidate. 7.10.1 is the newest stable, lists
  PostgreSQL 18 as supported, and its Node range (`>=24`) includes Node 26.
  Prisma 7 needs the `pg` driver adapter and a `prisma.config.ts`; both are set up.
- **Revisit:** when Prisma 8 is generally available and has had one patch release.

## 2026-12-17: Secrets live in `server/.env`

- **Decision:** the brief says keys live in `services/api/.env`, but its folder layout puts
  the backend in `server/`. Keys live in `server/.env`.
- **Alternatives:** a `services/api/` folder.
- **Reason:** match the folder layout; one backend folder.
- **Revisit:** if a second backend service is ever added.

## 2026-12-17: CI runs on Windows with the runner's PostgreSQL 17

- **Decision:** GitHub Actions uses `windows-latest` and starts its preinstalled
  PostgreSQL 17 service; the smoke test runs there too.
- **Alternatives:** a Linux runner with a Postgres service container (uses Docker);
  installing PostgreSQL 18 on the runner each run (slow).
- **Reason:** the brief rules out Docker, and Windows CI exercises `smoke.ps1` exactly
  as on the PC. The M0 schema uses nothing that differs between 17 and 18.
  PostgreSQL 18 itself is verified on the PC.
- **Revisit:** when the runner image ships PostgreSQL 18, or if a migration uses an 18-only feature.

## 2026-12-17: TypeScript 7, ES modules, shared package built to `dist`

- **Decision:** TypeScript 7.0.2 (current stable), `"type": "module"` everywhere,
  `NodeNext` resolution for server and shared, `Bundler` for the web app.
  `packages/shared` is compiled to `dist` and built first by the root scripts.
- **Alternatives:** TypeScript 6; consuming shared `.ts` sources directly.
- **Reason:** current stable compiler; building shared keeps the server's `node dist/index.js`
  free of any TypeScript loader at runtime.
- **Revisit:** if a tool in the chain does not support TypeScript 7.

## 2026-12-17: Server refuses `NODE_ENV=production`

- **Decision:** config validation throws when `NODE_ENV=production`.
- **Reason:** the brief requires refusal until authentication, per-user isolation,
  rate limiting and HTTPS exist (Milestone 5).
- **Revisit:** Milestone 5.

## 2026-12-17: Config read with Node's built-in `.env` loader

- **Decision:** use `process.loadEnvFile()` instead of the `dotenv` package.
- **Reason:** one fewer dependency; built into Node 26.
- **Revisit:** never, unless `.env` features beyond `KEY=value` are needed.
