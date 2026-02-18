# packages/shared — Zod schemas, types, DTOs

Shared validation and types used by all apps.

## Rules

- **`.safeParse()` always.** Never `.parse()`. Handle errors explicitly.
- **Schema naming**: `<Resource><Action>BodySchema`, `<Resource>QuerySchema`, `<Resource>ResponseSchema`.
- **`.strict()` on params/body** to reject unexpected fields.
- **Preprocess** query strings: coerce strings to numbers/booleans with `z.coerce`.
- **Compose** with `.merge()`, `.extend()`, `.pick()`, `.omit()`. Don't duplicate.
- **Infer types**: `z.infer<typeof schema>` — don't hand-write types that match schemas.

## Payload registry

`src/payloads/registry.ts` maps `mediaType` → Zod schema. Adding a new node type = add a schema file + register it. No migration needed.

## Testing

Vitest. Pure unit tests — no mocks needed. Test files live next to the file they test.

### What to test

- **Every exported schema**: valid input → `success: true`, invalid input → `success: false`.
- **Payload registry**: `validatePayload(mediaType, payload)` accepts valid payloads and rejects invalid ones per type.
- **Shared DTOs/types**: if any transform or compose logic exists, test the composition.

### Pattern

```ts
import { describe, it, expect } from "vitest";
import { someSchema } from "./some-schema";

describe("someSchema", () => {
  it("accepts valid input", () => {
    const result = someSchema.safeParse({ /* valid */ });
    expect(result.success).toBe(true);
  });

  it("rejects missing required fields", () => {
    const result = someSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});
```

### Commands

```bash
npm run test              # vitest run
npm run test:watch        # vitest --watch
```

## API contracts (`src/api/`)

Shared request/response Zod schemas for all endpoints. Both `apps/site` and `apps/intake` import from here. Defines the interface contract that prevents parallel agents from building incompatible shapes.

```
src/api/
├── responses.ts     # All response DTOs (NodeResponse, ChainResponse, etc.)
├── intake.ts        # Request body schemas for intake endpoints
├── site.ts          # Query/body schemas for site endpoints
├── errors.ts        # ErrorResponse schema
└── index.ts         # Barrel export
```

## Before you start — read these

See `context/index.md` for the full map. Key sections for this package:

- `design.md` lines 84–217 — Node payload system (Zod schemas per media type, registry)
- `design.md` lines 696–796 — API contracts (shared DTOs, request/response schemas)
- `design.md` lines 80–82 — Invariants (validation rules)
- `.coding-standards/zod.md` — Full Zod coding standards
