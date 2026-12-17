# JARVIS status

Last updated: 2026-12-17

Labels: **planned** (not written), **implemented** (written, not yet run on Shashi's PC),
**tested** (ran on Shashi's PC). Nothing is tested until it has run on the PC.

## Current milestone: M0, Foundations

| Item | State | Notes |
| --- | --- | --- |
| PostgreSQL 18 installed as a Windows service | tested | 18.7, service `postgresql-x64-18`, port 5432, `psql` on PATH. PostgreSQL 19 was removed first |
| `jarvis` database user and database | tested | Role `jarvis` (LOGIN, CREATEDB) owns database `jarvis` |
| Node.js 26.15.0, npm 11.21.3 | tested | Installed for the Administrator account on 2026-12-17 |
| npm workspaces repo (apps/web, server, packages/shared) | implemented | Old ChatGPT scaffold removed |
| Fastify server with `/health` that checks the database | implemented | Returns 200 when connected, 503 with the error otherwise, 2 s DB timeout |
| Prisma schema: User, Conversation, Message | tested | Migration `init` applied on the PC with `npm run db:deploy` |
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

- Fixed 2026-12-17: `npm test` on a fresh clone failed because the Prisma client had not been
  generated yet; `npm test` now runs `prisma generate` first.
- Fixed 2026-12-17: `smoke.ps1` failed in Windows PowerShell 5.1 because Prisma's stderr output
  was treated as an error. CI now runs the smoke test in Windows PowerShell 5.1 too.

- `npm audit` flagged `effect` (a dependency of the Prisma CLI) for a ReDoS advisory.
  Pinned to 3.22.6 with an npm override; remove the override when Prisma ships the fix.

## Next

1. Pull the fixes, then `npm test` and `npm run smoke` pass on the PC.
2. Open the web page from the Galaxy on home Wi-Fi.
3. Merge PR 1, then start Milestone 1.
