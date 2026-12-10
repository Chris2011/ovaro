# syntax=docker/dockerfile:1
#
# Ovaro in a container (ADR-010): the Ovaro server – the app, its sign-in and its API – on port 8787. It needs a
# PostgreSQL (DATABASE_URL); `docker compose up` (compose.yaml) starts both. Environment: docs/wiki/server.md.
#
#   docker build -t ovaro .
#   docker run --rm -p 127.0.0.1:8787:8787 -e DATABASE_URL=postgres://… -e OVARO_PUBLIC_URL=https://… ovaro

FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY --chown=node:node . .
RUN npm run build

FROM node:22-bookworm-slim AS server
WORKDIR /app
ENV NODE_ENV=production
# attached files, unless a bucket is set up (OVARO_S3_*): mount a volume here
ENV OVARO_FILES_DIR=/data/files
RUN chown node:node /app && mkdir -p /data/files && chown -R node:node /data
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY --chown=node:node server ./server
COPY --chown=node:node --from=build /app/dist ./dist
EXPOSE 8787
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:8787/api/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server/main.ts"]
