# Multi-stage Dockerfile for slopism Node.js services
# Usage:
#   docker build --target intake -t slopism-intake .
#   docker build --target layout-worker -t slopism-layout-worker .
#   docker build --target site -t slopism-site .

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
COPY apps/site/package.json apps/site/
RUN npm ci

# ── Builder: backend (intake + layout-worker, no Next.js) ─────────
FROM base AS builder-backend
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate --schema=packages/db/prisma/schema.prisma
RUN npx turbo build --filter=@slopism/shared --filter=@slopism/db --filter=@slopism/graph
RUN npx turbo build --filter=@slopism/intake --filter=@slopism/layout-worker

# ── Builder: site (Next.js, needs NEXT_PUBLIC_* baked in) ─────────
FROM base AS builder-site
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=""
ARG NEXT_PUBLIC_SITE_URL="http://localhost:3000"
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate --schema=packages/db/prisma/schema.prisma
RUN npx turbo build --filter=@slopism/shared --filter=@slopism/db --filter=@slopism/graph
RUN npx turbo build --filter=@slopism/site

# ── Intake ────────────────────────────────────────────────────────
FROM base AS intake
COPY --from=builder-backend /app/node_modules ./node_modules
COPY --from=builder-backend /app/packages ./packages
COPY --from=builder-backend /app/apps/intake ./apps/intake
COPY --from=builder-backend /app/package.json ./
COPY --from=builder-backend /app/turbo.json ./
EXPOSE 3001
CMD ["npx", "tsx", "apps/intake/src/index.ts"]

# ── Layout Worker ─────────────────────────────────────────────────
FROM base AS layout-worker
COPY --from=builder-backend /app/node_modules ./node_modules
COPY --from=builder-backend /app/packages ./packages
COPY --from=builder-backend /app/apps/layout-worker ./apps/layout-worker
COPY --from=builder-backend /app/package.json ./
COPY --from=builder-backend /app/turbo.json ./
CMD ["npx", "tsx", "apps/layout-worker/src/index.ts"]

# ── Site (Next.js standalone) ─────────────────────────────────────
FROM base AS site
COPY --from=builder-site /app/apps/site/.next/standalone ./
COPY --from=builder-site /app/apps/site/.next/static ./apps/site/.next/static
COPY --from=builder-site /app/apps/site/public ./apps/site/public
COPY --from=builder-site /app/MANIFESTO.json ./MANIFESTO.json
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
EXPOSE 3000
CMD ["node", "apps/site/server.js"]
