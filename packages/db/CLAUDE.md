# packages/db — Prisma

Shared database client, schema, migrations, seed.

## Rules

- **Singleton client** via `globalThis` to prevent hot-reload duplication. Exported from `src/index.ts`.
- **Services layer only.** No app should import Prisma in routes, logic, or components — only in service files.
- **`toResponse()` on every model** that crosses an API boundary. Static method. Never expose raw Prisma types to clients.
- **Migrations**: `prisma migrate dev` locally, `prisma migrate deploy` in CI/prod.
- **Schema changes**: edit `prisma/schema.prisma`, run `prisma migrate dev --name <description>`.

## Before you start — read these

See `context/index.md` for the full map. Key sections for this package:

- `design.md` lines 361–588 — Full database schema (all models, relations, indexes, enums, OctreeNode)
- `design.md` lines 590–629 — Clusters (auto-generation, assignment)
- `.coding-standards/prisma.md` — Full Prisma coding standards
- `prisma/CLAUDE.md` — Prisma folder runtime guide (schema + large seed generator + usage commands)
