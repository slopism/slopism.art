# Multi-stage Dockerfile for slopism Node.js services
# Usage:
#   docker build --target intake -t slopism-intake .
#   docker build --target layout-worker -t slopism-layout-worker .

# ── Base ──────────────────────────────────────────────────────────
FROM node:20-alpine AS base
WORKDIR /app
RUN corepack enable

# ── Dependencies ──────────────────────────────────────────────────
FROM base AS deps
COPY package.json package-lock.json turbo.json ./
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
COPY packages/graph/package.json packages/graph/
COPY apps/intake/package.json apps/intake/
COPY apps/layout-worker/package.json apps/layout-worker/
RUN npm ci

# ── Builder ───────────────────────────────────────────────────────
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Generate Prisma client
RUN npx prisma generate --schema=packages/db/prisma/schema.prisma
# Build packages first (they're dependencies), then apps
RUN npx turbo build --filter=@slopism/shared --filter=@slopism/db --filter=@slopism/graph
RUN npx turbo build --filter=@slopism/intake --filter=@slopism/layout-worker

# ── Intake ────────────────────────────────────────────────────────
FROM base AS intake
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/intake ./apps/intake
COPY --from=builder /app/package.json ./
COPY --from=builder /app/turbo.json ./
EXPOSE 3001
CMD ["node", "apps/intake/dist/index.js"]

# ── Layout Worker ─────────────────────────────────────────────────
FROM base AS layout-worker
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/layout-worker ./apps/layout-worker
COPY --from=builder /app/package.json ./
COPY --from=builder /app/turbo.json ./
CMD ["node", "apps/layout-worker/dist/index.js"]
