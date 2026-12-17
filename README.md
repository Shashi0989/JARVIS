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
Copy-Item server\.env.example server\.env   # then edit server\.env: password, LAN IP
npm run db:deploy                             # apply committed migrations
npm run smoke                                 # build, start, check /health
```

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev:server` | Start the API with reload on http://0.0.0.0:3000 |
| `npm run dev:web` | Start the web app on http://0.0.0.0:5173 (open from phone at `http://<PC-LAN-IP>:5173`) |
| `npm test` | Unit tests, plus the database test when `server\.env` exists |
| `npm run typecheck` | Type-check every workspace |
| `npm run build` | Build shared, server and web |
| `npm run db:migrate` | Create a new migration after editing `server/prisma/schema.prisma` |
| `npm run db:deploy` | Apply committed migrations |
| `npm run smoke` | End-to-end smoke test |

Secrets live only in `server\.env`, which Git ignores. Never put keys in `apps/web`.
