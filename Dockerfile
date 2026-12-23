FROM node:22-bookworm-slim AS build
WORKDIR /app
ARG VITE_BDSMLR_OUTAGE_BANNER
ENV VITE_BDSMLR_OUTAGE_BANNER=$VITE_BDSMLR_OUTAGE_BANNER
RUN npm install -g pnpm@10
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=build /app/.output ./.output
COPY --from=build /app/src/db/migrations ./src/db/migrations
RUN mkdir -p /app/downloads
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
