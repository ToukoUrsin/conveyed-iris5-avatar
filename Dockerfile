FROM oven/bun:1.3 AS build
WORKDIR /app
COPY package.json bun.lock* ./
RUN bun install
COPY . .
RUN bun run build

FROM oven/bun:1.3-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY server ./server
ENV PORT=8080 DIST=/app/dist
EXPOSE 8080
CMD ["bun", "server/index.ts"]
