# syntax=docker/dockerfile:1.7
#
# Production image for QuestionPro Custom Apps deployment pipeline.
# Complies with platform rules:
# - Base image: node:24-alpine
# - Runs as non-root user 'node'
# - Exposes port 3000 and /api/health
# - Multi-stage build with Next.js standalone output
# - Optimized for 1GB Memory (max-old-space-size=768), 0.5 CPU, 10GB Disk

FROM node:24-alpine AS deps
WORKDIR /app

# Install dependencies
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --ignore-scripts; else npm install --ignore-scripts; fi

FROM node:24-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Set memory limit during build to prevent build-time OOM
ENV NODE_OPTIONS="--max-old-space-size=768"
RUN mkdir -p public data && npm run build

FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
# Memory optimization for 1GB container limit
ENV NODE_OPTIONS="--max-old-space-size=768"

# Copy Next.js standalone server and compiled assets
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

# Copy migration script required by Custom Apps deploy agent
COPY --from=builder --chown=node:node /app/migrate.js ./migrate.js

# Copy data folder (for fallback local SQLite if used)
COPY --from=builder --chown=node:node /app/data ./data

# Ensure node owns app directory
RUN chown -R node:node /app

USER node
EXPOSE 3000

CMD ["node", "server.js"]
