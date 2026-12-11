FROM node:24-bookworm-slim

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY api/package.json api/package.json
COPY web/package.json web/package.json
RUN pnpm install --frozen-lockfile

COPY api api
RUN pnpm --filter @carry-me/api build

WORKDIR /app/api

CMD ["node", "dist/main.js"]
