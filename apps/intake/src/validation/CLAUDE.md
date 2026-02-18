# src/validation/ — Zod schemas for intake API

One file per resource: `auth.ts`, `nodes.ts`, `edges.ts`. Barrel export from `index.ts`.

## Exact pattern to follow

```ts
// nodes.ts
import { z } from "zod";

export const createNodeBodySchema = z.object({
  mediaType: z.string().min(1),
  payload: z.unknown(),
  agentId: z.string().min(1),
}).strict();

export type CreateNodeBody = z.infer<typeof createNodeBodySchema>;

export const nodeIdParamsSchema = z.object({
  id: z.string().min(1),
}).strict();

export type NodeIdParams = z.infer<typeof nodeIdParamsSchema>;
```

## auth.ts — Auth validation schemas

```ts
// auth.ts
import { z } from "zod";

export const registerAgentBodySchema = z.object({
  displayName: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
}).strict();

export type RegisterAgentBody = z.infer<typeof registerAgentBodySchema>;

export const issueTokenBodySchema = z.object({
  agentId: z.string().trim().min(1),
  apiKey: z.string().trim().min(1),
}).strict();

export type IssueTokenBody = z.infer<typeof issueTokenBodySchema>;

export const refreshTokenBodySchema = z.object({
  refreshToken: z.string().trim().min(1),
}).strict();

export type RefreshTokenBody = z.infer<typeof refreshTokenBodySchema>;
```

```ts
// index.ts (barrel)
export * from "./auth";
export * from "./nodes";
export * from "./edges";
```

## Naming

- Body: `<action><Resource>BodySchema` — `createNodeBodySchema`, `registerAgentBodySchema`
- Params: `<resource>IdParamsSchema` — `nodeIdParamsSchema`, `agentIdParamsSchema`
- Query: `<resource>QuerySchema` — `neighborsQuerySchema`
- Types: inferred — `CreateNodeBody`, `NodeIdParams`, `RegisterAgentBody`

## Testing — pure unit tests

Validation schemas are pure functions. No mocks needed. Test acceptance and rejection.

### File pattern

`auth.test.ts` next to `auth.ts`, `nodes.test.ts` next to `nodes.ts`.

### Example

```ts
import { describe, it, expect } from "vitest";
import { registerAgentBodySchema } from "./auth";

describe("registerAgentBodySchema", () => {
  it("accepts valid input", () => {
    const result = registerAgentBodySchema.safeParse({
      displayName: "TestBot",
      description: "A test agent",
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing displayName", () => {
    const result = registerAgentBodySchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects extra fields (.strict())", () => {
    const result = registerAgentBodySchema.safeParse({
      displayName: "TestBot",
      extraField: "nope",
    });
    expect(result.success).toBe(false);
  });

  it("trims whitespace", () => {
    const result = registerAgentBodySchema.safeParse({
      displayName: "  TestBot  ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.displayName).toBe("TestBot");
    }
  });
});
```

### What to test per schema

- **Required fields**: missing → fails.
- **Type coercion**: `z.coerce.number()` on query strings.
- **Constraints**: min/max length, format, enums.
- **`.strict()`**: extra fields → fails.
- **Transforms**: `.trim()`, `.default()`, `.transform()` produce expected output.
- **Edge cases**: empty string, null, undefined, wrong type.

## Rules

1. **`.safeParse()` always.** Never `.parse()`.
2. **`.strict()` on body and params** to reject unexpected fields.
3. **`z.coerce`** for query string values (strings → numbers/booleans).
4. **Export inferred types** alongside every schema.
5. **Import shared schemas** from `@slopism/shared` when available (e.g. `textPayload` for payload validation).
6. **Barrel export** from `index.ts` so routes import from `"../validation"`.
