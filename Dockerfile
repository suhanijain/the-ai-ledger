# Multi-stage production build for The Agentic Ledger (Express + Vite + DuckDB)
FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
RUN npm run build

# Runtime image
FROM node:22-bookworm-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/data

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server
COPY --from=builder /app/data ./seed-data

# Prepare persistent volume directory; on first boot copy seed DuckDB if empty
RUN mkdir -p /data && chown -R node:node /app /data

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["sh", "-c", "if [ ! -f /data/agentic_ai.duckdb ] && [ -f /app/seed-data/agentic_ai.duckdb ]; then cp /app/seed-data/agentic_ai.duckdb* /data/ 2>/dev/null || true; fi && exec node dist-server/server.js"]
