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

## 2026-12-17: Official Google Gen AI SDK for the Gemini adapter

- **Decision:** `@google/genai` 3.11.1, imported only by `server/src/providers/gemini.ts`.
- **Alternatives:** raw `fetch` to the REST API with our own SSE parsing (no dependency).
- **Reason:** official, documented, tracks API changes; the adapter boundary keeps it contained,
  so dropping it later touches one file.
- **Revisit:** if the SDK becomes heavy or breaks on Node upgrades.

## 2026-12-17: Model registry and role assignments live in the database

- **Decision:** tables `Provider`, `AiModel` (capabilities, limits) and `RoleAssignment`
  (role, position, model). `GEMINI_MODEL` in `server/.env` is read once, on first start, to
  register Gemini for the CONVERSATION role; after that the database is the source of truth.
- **Reason:** the brief: configuration is data, not code; changing a role's model needs no redeploy.
- **Revisit:** M2 adds editing in Settings; M4 uses the registry for routing.

## 2026-12-17: Fallback only before the first token

- **Decision:** if a role's model fails with a retryable error before producing text, the next
  model takes over and the switch is shown. Once text has streamed, a failure ends the reply with
  an error and the partial text is saved with that error.
- **Reason:** switching mid-answer would splice two different answers together.

## 2026-12-17: One local owner user until sign-in

- **Decision:** every conversation belongs to a fixed local owner user until Milestone 5.
- **Reason:** no authentication yet; the server refuses production mode, so this never faces the internet.
- **Revisit:** Milestone 5 (Google sign-in, per-user isolation).

## 2026-12-17: The web dev server proxies `/api` to the backend

- **Decision:** Vite forwards `/api` and `/health` to `localhost:3000`; the web app calls its own origin.
- **Alternatives:** the phone calls port 3000 directly with the PC's address in `CORS_ORIGINS`.
- **Reason:** the hotspot changes the PC's address; with the proxy nothing needs editing, and no CORS.
- **Revisit:** Milestone 5, when the server and PWA are hosted.

## 2026-12-17: Integration tests use a separate `<name>_test` database

- **Decision:** tests create and migrate `jarvis_test` and empty it between tests.
- **Reason:** tests must never touch real conversations or the model configuration.

## 2026-12-17: Gemini free tier and privacy

- **Decision:** start on the free tier of the Gemini API.
- **Note:** on unpaid tiers Google may use prompts and responses to improve its products.
  Avoid sending private material through JARVIS until this is reviewed.
- **Revisit:** when deciding whether to enable billing on the AI Studio project.

## 2026-12-17: Prefer IPv4 for outgoing connections

- **Decision:** the server calls `dns.setDefaultResultOrder("ipv4first")` at startup
  (`server/src/net.ts`); `PREFER_IPV6=true` turns it off.
- **Evidence:** on the PC's phone hotspot, Node's requests to Google over IPv6 hung for 90 s,
  while IPv4 answered in about 3 s (`npm run diagnose:gemini`). This was the cause of the
  "Gemini did not answer in time" errors.
- **Alternatives:** fix the hotspot's IPv6, or disable IPv6 on the Windows adapter (affects every app).
- **Revisit:** Milestone 5, when the server is hosted.

## 2026-12-17: Gemini API version v1beta

- **Decision:** the adapter calls `v1beta` (the SDK default is `v1`); `GEMINI_API_VERSION` overrides it.
- **Reason:** `v1` returned HTTP 503 for JARVIS's requests from the PC while `v1beta` worked.
  Some of that may also have been the IPv6 problem above; v1beta is the version AI Studio documents.

## 2026-12-18: Gemini thinking level defaults to low
- **Context:** replies took 12-16 s on gemini-3.8-flash, mostly "thinking" (about 500 hidden tokens for a three-word answer); the model's default level is medium.
- **Decision:** the adapter sends `thinkingConfig.thinkingLevel = "low"`; `GEMINI_THINKING_LEVEL` in `server/.env` changes it (minimal, low, medium, high, or `model` to send nothing). If a model rejects the level with HTTP 400, the adapter retries once without it.
- **Trade-off:** less thinking can weaken answers to hard questions. A per-role or per-message setting can come later.
