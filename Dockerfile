FROM oven/bun:1.4.2

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY server.tsx client.tsx tsconfig.json ./
COPY views ./views
RUN bun run build

ARG BUILD_VERSION=unknown
ENV BUILD_VERSION=$BUILD_VERSION NODE_ENV=production

EXPOSE 3000

CMD ["bun", "server.tsx"]
