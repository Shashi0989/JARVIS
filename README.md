# JARVIS

A personal assistant controlled by voice or text, from phone or PC. Built alone,
step by step, on Windows 11 and PowerShell (no WSL, no Docker).

- Current state: [docs/STATUS.md](docs/STATUS.md)
- Why things are the way they are: [docs/DECISIONS.md](docs/DECISIONS.md)
- Using JARVIS from the phone (Wi-Fi, hotspot, firewall): [docs/PHONE-ACCESS.md](docs/PHONE-ACCESS.md)

## Layout

```
apps/web/          PWA (Vite + TypeScript)
server/            Fastify backend (TypeScript, Zod, Prisma)
  prisma/          schema and migrations (committed)
  src/             app, config, routes, db
  test/            Vitest tests
packages/shared/   Zod schemas and enums used by web and server
docs/              STATUS.md, DECISIONS.md
scripts/           PowerShell setup and smoke tests
```

## Requirements

- Windows 11, PowerShell
- Node.js 26 (see `.node-version`), npm 11
- PostgreSQL 18, native Windows install, running as a service

## First-time setup (PowerShell, from the repo folder)

```powershell
npm install
Copy-Item server\.env.example server\.env   # then edit: database password, GEMINI_API_KEY, GEMINI_MODEL
npm run db:deploy                             # apply committed migrations
npm run smoke                                 # build, start, check /health
```

## Everyday commands

Easiest: double-click `scripts\start-jarvis.cmd`. It opens the server and the web app in two windows and prints the address for the phone.

Every command below runs from the repo folder (`cd "$env:USERPROFILE\dev\jarvis"` first).

| Command | What it does |
| --- | --- |
| `npm run dev:server` | Start the API with reload on http://0.0.0.0:3000 |
| `npm run dev:web` | Start the web app on http://0.0.0.0:5173 (open from phone at `http://<PC-LAN-IP>:5173`); it forwards `/api` to the server |
| `npm test` | Unit tests, plus database tests (in a separate `jarvis_test` database) when `server\.env` exists |
| `npm run typecheck` | Type-check every workspace |
| `npm run build` | Build shared, server and web |
| `npm run db:migrate` | Create a new migration after editing `server/prisma/schema.prisma` |
| `npm run db:deploy` | Apply committed migrations |
| `npm run smoke` | End-to-end smoke test |
| `npm run ai -- list` | Show which AI model fills each role, in fallback order |
| `npm run ai -- add CONVERSATION gemini <model>` | Add a model to a role as a fallback (checks it exists first) |
| `npm run ai -- remove CONVERSATION <model>` | Remove a model from a role |

Secrets live only in `server\.env`, which Git ignores. Never put keys in `apps/web`.

## API (Milestone 1)

| Endpoint | What it does |
| --- | --- |
| `GET /health` | Server and database status |
| `POST /api/chat` | Send `{ content, conversationId?, inputMode? }`; the reply streams back as Server-Sent Events |
| `GET /api/conversations` | Conversation list, newest first |
| `GET /api/conversations/:id` | One conversation with its messages |
| `GET /api/ai/registry` | Providers, models (capabilities, limits) and which model fills each role |

## Adding an AI provider

Add one file in `server/src/providers/` that implements `ApiAdapter` (`types.ts`), add one line to
`adapterFactories` in `server/src/providers/index.ts`, then register the provider and its models in
the database. No other file may import a provider SDK or name a provider.
