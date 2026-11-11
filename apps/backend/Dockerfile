# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20 AS dependencies
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV CI=true
WORKDIR /workspace
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates fonts-liberation libreoffice-writer openssl \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@12.9.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
RUN --mount=type=cache,id=promebel-pnpm,target=/pnpm/store \
    pnpm fetch --store-dir=/pnpm/store
RUN --mount=type=cache,id=promebel-pnpm,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile --filter @promebel/backend... --store-dir=/pnpm/store
COPY tsconfig.base.json ./
COPY apps/backend apps/backend
FROM dependencies AS build
RUN --mount=type=cache,id=promebel-pnpm,target=/pnpm/store \
    pnpm --filter @promebel/backend exec prisma generate \
    && pnpm --filter @promebel/backend build \
    && pnpm --filter @promebel/backend deploy --prod --prefer-offline --frozen-lockfile --store-dir=/pnpm/store /out/backend

# Development uses the installed CLI dependencies. Generated Prisma files are
# written inside the container, while the host source is mounted read-only.
FROM dependencies AS development
ENV NODE_ENV=development
RUN chown node:node /workspace/package.json /workspace/pnpm-workspace.yaml /workspace/pnpm-lock.yaml /workspace/tsconfig.base.json \
    && chown -R node:node /workspace/apps/backend \
    && mkdir -p /app/storage/contracts /app/storage/order-attachments /app/storage/contract-templates \
    && chown -R node:node /app/storage
WORKDIR /workspace/apps/backend
USER node
HEALTHCHECK --interval=5s --timeout=5s --start-period=30s --retries=12 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/v1/health', {signal: AbortSignal.timeout(3000)}).then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["sh", "-c", "pnpm exec prisma generate && exec pnpm dev"]

# Migration tools are separate from the running API image.
FROM build AS tooling
ENV NODE_ENV=production
ENV CHECKPOINT_DISABLE=1
ENV PRISMA_HIDE_UPDATE_MESSAGE=1
ENV XDG_CACHE_HOME=/tmp/.cache
WORKDIR /workspace/apps/backend
USER node
CMD ["node", "scripts/migrate-docker.cjs"]

FROM node:24-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20 AS runtime
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates fonts-liberation libreoffice-writer \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /out/backend ./
RUN mkdir -p /app/storage/contracts /app/storage/order-attachments /app/storage/contract-templates && chown -R node:node /app/storage
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/v1/health', {signal: AbortSignal.timeout(3000)}).then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "dist/main.js"]
