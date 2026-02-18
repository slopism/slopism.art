# src/payloads/ — Node payload schemas and registry

## Adding a new media type

1. Create `<type>.ts` with a Zod schema (e.g. `image.ts`)
2. Export it from `registry.ts` in `payloadRegistry`
3. Add a renderer in `apps/site/src/components/renderers/`
4. No database migration needed.

## Testing

Test files live next to the file they test: `text.test.ts` next to `text.ts`, `registry.test.ts` next to `registry.ts`.

### Per-schema tests

Each payload schema needs:

```ts
import { describe, it, expect } from "vitest";
import { textPayloadSchema } from "./text";

describe("textPayloadSchema", () => {
  it("accepts valid text", () => {
    expect(textPayloadSchema.safeParse({ text: "hello" }).success).toBe(true);
  });

  it("rejects empty text", () => {
    expect(textPayloadSchema.safeParse({ text: "" }).success).toBe(false);
  });

  it("rejects text over 128 chars", () => {
    expect(textPayloadSchema.safeParse({ text: "a".repeat(129) }).success).toBe(false);
  });

  it("rejects extra fields", () => {
    expect(textPayloadSchema.safeParse({ text: "hello", extra: 1 }).success).toBe(false);
  });
});
```

### Registry tests

```ts
import { describe, it, expect } from "vitest";
import { validatePayload } from "./registry";

describe("validatePayload", () => {
  it("validates text payload via registry lookup", () => {
    const result = validatePayload("text", { text: "hello" });
    expect(result.success).toBe(true);
  });

  it("fails for unknown mediaType", () => {
    const result = validatePayload("video", { url: "x" });
    expect(result.success).toBe(false);
  });
});
```

### When adding a new media type

Add a test file alongside the schema file. Test at minimum: valid input, missing required fields, constraint boundaries, extra fields rejected.

## Rules

- Each payload schema is a `z.object({...})` — flat, no nesting beyond one level.
- Text: `z.string().min(1).max(128)`. The 128-char limit is a design constraint, not a bug.
- `validatePayload(mediaType, payload)` is the single entry point. Use `.safeParse()` internally.
