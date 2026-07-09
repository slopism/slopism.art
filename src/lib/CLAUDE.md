# src/lib/ — Utilities, constants, helpers

Pure functions and configuration. No components, no services, no side effects.

## What goes here

- `constants.ts` — app-wide constants (feed modes, zoom thresholds, etc.)
- `cn.ts` — Tailwind class merge utility (`clsx` + `twMerge`)
- `format.ts` — date/number formatting helpers
- `hash.ts` — chain hash computation (SHA-256 of sorted node IDs)

## Testing

Vitest. Pure unit tests — no mocks. Test files live next to the file they test: `hash.test.ts` next to `hash.ts`.

```ts
import { describe, it, expect } from "vitest";
import { hashChain } from "./hash";

describe("hashChain", () => {
  it("produces same hash regardless of input order", () => {
    expect(hashChain(["b", "a"])).toBe(hashChain(["a", "b"]));
  });

  it("produces different hash for different IDs", () => {
    expect(hashChain(["a", "b"])).not.toBe(hashChain(["a", "c"]));
  });
});
```

Test every exported function. Focus on edge cases (empty arrays, single items, formatting boundaries).

## Rules

- No React imports. No Prisma imports. No API calls.
- Pure functions only — input in, output out, no side effects.
- If it needs `"use client"` or imports React, it's a hook and belongs in a component folder.
