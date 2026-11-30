# Production image: build with Bun, serve with Node (node:sqlite stores the site log).
FROM oven/bun:1 AS bun

FROM node:24-bookworm-slim AS build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile
COPY . .
# Lovable's config targets Cloudflare by default; NITRO_PRESET picks a self-hosted Node server.
RUN NITRO_PRESET=node-server bun run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    KAARYA_DATA_DIR=/data \
    NODE_NO_WARNINGS=1
# eSpeak NG reads updates back in Kannada, Hindi or English when a device has no voice for them.
RUN apt-get update  && apt-get install -y --no-install-recommends espeak-ng  && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/.output ./.output
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8080
CMD ["node", ".output/server/index.mjs"]
