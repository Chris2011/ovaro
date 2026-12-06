# syntax=docker/dockerfile:1
#
# Ovaro in a container – two targets:
#
#   dev (default)  the Vite dev server with the remote API: REST at /api, Swagger UI at /api/docs, MCP at /mcp
#                  docker build -t ovaro .            docker run --rm -p 127.0.0.1:5173:5173 ovaro
#   static         the production build served by nginx (no remote API – it needs the dev server)
#                  docker build --target static -t ovaro:static .   docker run --rm -p 127.0.0.1:8080:80 ovaro:static
#
# Or simply: docker compose up   (see compose.yaml)

FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY --chown=node:node . .
RUN npm run build

FROM nginx:1.27-alpine AS static
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/docker/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80

# last stage = what `docker build` makes without --target
FROM deps AS dev
COPY --chown=node:node . .
# the installable plugin packages, served under /plugins/
RUN node scripts/build-plugins.mjs
ENV NODE_ENV=development
# connections reach the container from its network, not from 127.0.0.1 – so the port may only be published on the host's
# 127.0.0.1 (as below). Published on all interfaces, set OVARO_REMOTE_TOKEN: the remote API can change the workspace
ENV OVARO_REMOTE_TRUST_NETWORK=1
EXPOSE 5173
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:5173/api/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"
# --host: reachable through the published port; who may use the remote API: src/shared/requestGuard.ts
CMD ["npx", "vite", "--host", "0.0.0.0", "--port", "5173", "--strictPort"]
