FROM node:26.15.0-bookworm-slim AS base

WORKDIR /app

RUN npm install --global pnpm@12.29.0


FROM base AS build

COPY . .

RUN pnpm install --frozen-lockfile
RUN pnpm build


FROM base AS production-dependencies

COPY . .

RUN pnpm install --prod --frozen-lockfile --ignore-scripts


FROM node:26.15.0-bookworm-slim AS production

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.output ./.output
COPY --from=build --chown=node:node /app/runtime ./runtime
COPY --from=build --chown=node:node /app/server/database ./server/database
COPY --from=build --chown=node:node /app/server/auth ./server/auth
COPY --from=build --chown=node:node /app/shared ./shared
COPY --from=build --chown=node:node /app/scripts/database.mjs ./scripts/database.mjs

USER node

EXPOSE 3000

CMD ["node", "runtime/server.mjs"]