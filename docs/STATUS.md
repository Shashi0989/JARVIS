# JARVIS status

Last updated: 2026-12-17

Labels: **planned** (not written), **implemented** (written, not yet run on Shashi's PC),
**tested** (ran on Shashi's PC). Nothing is tested until it has run on the PC.

## Current milestone: M0, Foundations

| Item | State | Notes |
| --- | --- | --- |
| PostgreSQL 18 installed as a Windows service | in progress | Step 1 of M0, walking through the installer |
| `jarvis` database user and database | planned | Next step after the install is verified |
| npm workspaces repo (apps/web, server, packages/shared) | implemented | Old ChatGPT scaffold removed |
| Fastify server with `/health` that checks the database | implemented | Returns 200 when connected, 503 with the error otherwise, 2 s DB timeout |
| Prisma schema: User, Conversation, Message | implemented | First migration `init` committed |
| Shared Zod schemas and enums (InputMode, MessageRole, TaskStatus) | implemented | A test checks they match the Prisma enums |
| Vitest | implemented | Config, health, CORS, enum and database tests |
| GitHub Actions CI (Windows runner) | implemented | Typecheck, build, tests, migrations, smoke test |
| `scripts/smoke.ps1` | implemented | Not yet run on Windows |
| Minimal web page showing server health | implemented | Not a PWA yet (M2) |
| docs/STATUS.md, docs/DECISIONS.md | implemented | |

M0 is done when: smoke.ps1 passes on the PC, `/health` reports the database connected,
CI is green, migrations are committed.

## Verified outside the PC

These ran in Claude's Linux sandbox with Node 26.15.0 and PostgreSQL 16, which shows the
code works but does not count as tested here: unit tests, the database integration test,
`prisma migrate dev`, the server answering `/health` with the database connected, the web build.

## Known issues

- `npm audit` flagged `effect` (a dependency of the Prisma CLI) for a ReDoS advisory.
  Pinned to 3.22.6 with an npm override; remove the override when Prisma ships the fix.

## Next

1. Finish the PostgreSQL 18 install and verify the service and `psql --version`.
2. Create the `jarvis` role and database, fill in `server\.env`.
3. Clone the repo, `npm install`, `npm run db:deploy`, `npm run smoke`.
4. Open the web page from the Galaxy on home Wi-Fi.
