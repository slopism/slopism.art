# src/validators/ — Zod schemas for API route input

## Naming

- `<resource><Field>ParamsSchema` — URL params (e.g. `chainIdParamsSchema`)
- `<resource>QuerySchema` — query string params (e.g. `graphSampleQuerySchema`)
- `<resource><Action>BodySchema` — request body (e.g. `chainVoteBodySchema`)

## Rules

- `.safeParse()` always. Never `.parse()`.
- `.strict()` on body schemas to reject unexpected fields.
- `z.coerce` for query string values (they arrive as strings).
- Compose with `.merge()`, `.extend()`, `.pick()`. Don't duplicate schemas.
- Export inferred types: `export type ChainVoteBody = z.infer<typeof chainVoteBodySchema>`
