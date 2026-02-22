# Shader Lab App (Standalone) — Product + API Spec v0
## 1. Goal
Build a standalone app where we can:
1. Search for visual candidates (shaders/material recipes/scenes).
2. View candidates in reproducible preview scenes.
3. Configure parameters live.
4. Share exact states as links/tokens for feedback loops.
The main purpose is to reduce ambiguity in visual direction by making iteration explicit and reproducible.
## 2. Product Scope
### In scope (v1)
1. Local-first app, deployable later.
2. Recipe registry for Three.js shader/material examples.
3. Fast preview pages with controls.
4. API to search, fetch, mutate config state, and generate share links.
5. Snapshot generation (image + token) for review.
6. License metadata per recipe/source.
### Out of scope (v1)
1. Full public marketplace economics.
2. User billing/subscriptions.
3. Cross-team permissions matrix beyond basic owner/editor/viewer.
4. Automatic code import from any external source without review.
## 3. Architecture (high level)
### Services
1. `apps/lab-web` (Next.js or Vite + React): UI + local render canvas.
2. `apps/lab-api` (Node/Fastify or Express): search/config/share endpoints.
3. `apps/lab-renderer` (optional worker): server-side snapshot rendering jobs.
4. `packages/lab-shared`: types/schemas/contracts.
5. `packages/lab-recipe-registry`: curated recipes, scenes, uniform schemas.
### Storage
1. Postgres for entities and search metadata.
2. Object storage for snapshots (local filesystem in dev, S3-compatible in prod).
3. Redis (optional) for render job queue + transient cache.
### Search
1. Postgres FTS for v1.
2. Optional vector index in v2 for semantic search.
## 4. Core Domain Model
| Entity | Purpose |
|---|---|
| `Source` | Origin of recipe snippet or concept (`lygia`, `shadertoy`, `three-example`, manual). |
| `Recipe` | Reusable shader/material configuration package (code + metadata). |
| `RecipeVersion` | Immutable version of a recipe, with schema and defaults. |
| `SceneTemplate` | Standardized preview scene setup (camera, lights, geometry, post FX). |
| `Variant` | Concrete configuration state for a recipe in a scene. |
| `ShareToken` | Encoded pointer to a variant state and view parameters. |
| `Snapshot` | Rendered image artifact tied to a variant/share token. |
| `Collection` | Group of recipes/variants for exploration batches. |
| `Feedback` | User comments tied to share token + optional image annotations. |
## 5. API Design Principles
1. Every external payload validated with Zod/JSON schema.
2. Versioned endpoints: `/api/v1/...`.
3. Immutable recipe versions, mutable variants.
4. Share links are deterministic and reproducible.
5. Client can reconstruct full view from a single token.
6. All API responses include `id`, `createdAt`, `updatedAt`.
## 6. API Surface by Workflow
## 6.1 Search
### `GET /api/v1/search/recipes`
Search across recipes by text + tags + capabilities.
Query params:
1. `q`: free text.
2. `tags`: comma-separated tags.
3. `source`: `lygia|shadertoy|three|custom`.
4. `look`: aesthetic intent (`organic`, `volumetric`, `filament`, `noise`, etc).
5. `perfTier`: `mobile|desktop|cinematic`.
6. `hasControl`: one or more control ids.
7. `sort`: `relevance|newest|popular`.
8. `limit`, `cursor`.
Response:
```json
{
  "items": [
    {
      "recipeId": "rcp_123",
      "versionId": "rcpv_9",
      "name": "Volumetric Fibrous Shell",
      "summary": "Organic shell with cavity contrast and micro-dot texture.",
      "tags": ["volumetric", "organic", "dots", "strand"],
      "source": "custom",
      "perfTier": "desktop",
      "thumbnailUrl": "/artifacts/thumbs/rcp_123.png",
      "defaultSceneTemplateId": "scene_blob_shell"
    }
  ],
  "nextCursor": "..."
}
```
### `GET /api/v1/search/scenes`
Search preview scene templates.
## 6.2 View
### `GET /api/v1/recipes/:recipeId`
Returns recipe metadata + latest stable version pointer.
### `GET /api/v1/recipes/:recipeId/versions/:versionId`
Returns immutable recipe bundle:
1. shader code references or inline blocks.
2. uniform schema.
3. defaults.
4. supported scene templates.
5. known limits/perf notes.
6. license/source attribution.
### `GET /api/v1/scene-templates/:sceneTemplateId`
Returns scene configuration:
1. geometry set.
2. camera defaults.
3. light rig defaults.
4. postprocessing graph.
### `GET /api/v1/variants/:variantId`
Returns current full configuration state for direct rendering.
## 6.3 Configure
### `POST /api/v1/variants`
Create new editable variant.
Body:
```json
{
  "recipeId": "rcp_123",
  "versionId": "rcpv_9",
  "sceneTemplateId": "scene_blob_shell",
  "name": "attempt-03"
}
```
### `PATCH /api/v1/variants/:variantId`
Partial update of variant config:
1. uniform values.
2. scene overrides.
3. camera pose.
4. post FX overrides.
Body example:
```json
{
  "uniforms": {
    "uDensity": 0.72,
    "uCavityContrast": 1.18,
    "uDotScale": 140
  },
  "camera": {
    "position": [2.1, 1.6, 4.8],
    "target": [0.0, 0.1, 0.0],
    "fov": 42
  }
}
```
### `POST /api/v1/variants/:variantId/reset`
Reset to recipe defaults or to named preset.
### `GET /api/v1/variants/:variantId/controls`
Returns normalized control panel schema so UI is generated dynamically.
## 6.4 Share
### `POST /api/v1/share-tokens`
Generate share token from variant snapshot of state.
Body:
```json
{
  "variantId": "var_88",
  "includeCamera": true,
  "includeSceneOverrides": true,
  "ttlDays": 365
}
```
Response:
```json
{
  "shareId": "shr_44",
  "token": "slab1_eyJ2IjoxLCJ2YXJpYW50SWQiOiJ2YXJfODgiLCJjYW0iOnsiLi4uIn19",
  "url": "http://localhost:4000/s/shr_44?t=slab1_...",
  "createdAt": "2026-02-22T18:20:00.000Z"
}
```
### `GET /api/v1/share-tokens/:shareId`
Returns resolved state payload for rendering + review.
### `POST /api/v1/share-tokens/:shareId/snapshots`
Creates snapshot job for this shared state.
### `GET /api/v1/snapshots/:snapshotId`
Returns artifact URL + metadata.
## 7. Supporting APIs Needed for Practical Usage
### `POST /api/v1/previews/validate`
Validates a recipe + current variant can compile and render.
Output:
1. compile errors by stage.
2. unsupported uniforms.
3. estimated perf class.
### `POST /api/v1/previews/benchmark`
Runs short performance probe on selected scene:
1. avg frame time.
2. p95 frame time.
3. estimated device tiers.
### `GET /api/v1/sources`
List source providers and ingestion status.
### `POST /api/v1/ingest/recipe`
Registers a candidate recipe from external source into draft state.
Body includes:
1. `sourceType`.
2. `sourceUrl`.
3. extracted metadata.
4. license confirmation.
## 8. Reproducibility and Token Format
Share token should carry:
1. token version.
2. recipe/version ids.
3. scene template id.
4. uniform patch map.
5. camera + target + fov.
6. layer toggles.
7. post FX controls.
8. optional notes hash.
Encoding:
1. JSON -> gzip -> base64url.
2. Prefix with `slab1_`.
3. Keep payload under URL-safe limit (target < 3KB). If larger, store server-side and issue short token pointer.
## 9. Minimal Response DTOs
All responses should include:
1. `ok: boolean`.
2. `data`.
3. `error` with typed code if failed.
4. `requestId`.
Error format:
```json
{
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "uDotScale must be <= 240",
    "details": [{"path":"uniforms.uDotScale","rule":"max","value":300}]
  },
  "requestId": "req_..."
}
```
## 10. Search Metadata Schema (important)
Recipe docs must store normalized searchable facets:
1. `visualTraits`: `["fibrous","porous","smooth","grainy","concave-dark","rim-lit"]`.
2. `technicalTraits`: `["raymarch","sdf","fbm","voronoi","post-bloom"]`.
3. `controlTraits`: list of controllable axes.
4. `perfCost`: rough score `1..5`.
5. `licenseType`: `MIT|CC-BY|CC-BY-NC|custom|unknown`.
This is what allows intent->candidate retrieval to work.
## 11. Review Loop API Sequence (the one we need for conversation)
1. Client sends intent prompt:
   - `POST /api/v1/recommendations/from-intent`
2. API maps intent to traits and searches recipes.
3. API returns top N candidates with generated preconfigured variants and share links.
4. User opens links and selects winner.
5. Feedback captured:
   - `POST /api/v1/feedback`
6. API stores feedback against share token for next iteration.
Intent request:
```json
{
  "prompt": "dark concave shell, tiny dots + strands, no icy gloss, chain visible in cavity",
  "constraints": {
    "perfTier": "mobile",
    "maxCandidates": 5
  }
}
```
Recommendation response:
```json
{
  "items": [
    {
      "label": "Candidate A",
      "shareUrl": "http://localhost:4000/s/shr_101?t=slab1_...",
      "why": ["higher concavity contrast", "lower specular", "denser strand mask"]
    }
  ]
}
```
## 12. Auth and Access
For local v1:
1. Optional no-auth mode.
2. If auth enabled: simple bearer token with roles `viewer|editor|admin`.
3. Write endpoints require `editor`.
## 13. Operational Requirements
1. OpenAPI spec generated from route schemas.
2. Request logging with `requestId`.
3. Snapshot job retries.
4. Hard timeout on render jobs.
5. Compile error telemetry for broken recipes.
## 14. Phased Build Plan
### Phase 1: Core local lab
1. Recipe registry.
2. Scene templates.
3. Variant CRUD.
4. Share token create/read.
5. Search endpoint with facets.
### Phase 2: Review acceleration
1. Snapshot worker.
2. Recommendations from intent.
3. Feedback capture.
### Phase 3: External ingestion
1. Source adapters.
2. License workflow.
3. Draft review + publish pipeline.
## 15. What to build first (API minimum set)
If we only ship the strict minimum to unblock your workflow, implement these first:
1. `GET /api/v1/search/recipes`
2. `GET /api/v1/recipes/:recipeId/versions/:versionId`
3. `POST /api/v1/variants`
4. `PATCH /api/v1/variants/:variantId`
5. `POST /api/v1/share-tokens`
6. `GET /api/v1/share-tokens/:shareId`
Everything else can follow once the loop is stable.
