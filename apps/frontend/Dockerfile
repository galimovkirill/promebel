# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20 AS dependencies
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV CI=true
WORKDIR /workspace
RUN npm install --global pnpm@12.9.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
RUN --mount=type=cache,id=promebel-pnpm,target=/pnpm/store \
    pnpm fetch --store-dir=/pnpm/store
RUN --mount=type=cache,id=promebel-pnpm,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile --filter @promebel/frontend... --store-dir=/pnpm/store
COPY tsconfig.base.json ./
COPY apps/frontend apps/frontend
FROM dependencies AS build
RUN NODE_ENV=production pnpm --filter @promebel/frontend build

FROM dependencies AS development
ENV NODE_ENV=development
RUN chown node:node /workspace/package.json /workspace/pnpm-workspace.yaml /workspace/pnpm-lock.yaml /workspace/tsconfig.base.json \
    && chown -R node:node /workspace/apps/frontend
WORKDIR /workspace/apps/frontend
USER node
HEALTHCHECK --interval=5s --timeout=5s --start-period=15s --retries=12 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:8080/', {signal: AbortSignal.timeout(3000)}).then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["pnpm", "exec", "vite", "--host", "0.0.0.0", "--port", "8080"]

FROM nginxinc/nginx-unprivileged:stable-alpine@sha256:15c994d10d6d78658721c3bcafff14cb281fba2a4bdf9d5ba92c416a472516e3 AS runtime
COPY docker/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /workspace/apps/frontend/dist /usr/share/nginx/html
ENV PUBLIC_SCHEME=http
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
USER 101:101
