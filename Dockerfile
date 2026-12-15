FROM oven/bun:1.4.2

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY server.tsx client.tsx tsconfig.json globals.css ./
COPY components ./components
COPY hooks ./hooks
COPY lib ./lib
COPY views ./views
COPY public ./public
RUN bun run build

ARG BUILD_VERSION=unknown
ENV BUILD_VERSION=$BUILD_VERSION NODE_ENV=production

EXPOSE 3000

CMD ["bun", "server.tsx"]
