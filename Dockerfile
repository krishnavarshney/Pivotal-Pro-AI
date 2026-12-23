FROM node:22-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY backend/package.json backend/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
# The frontend is plain files by now, so only the backend's packages stay
RUN npm ci --omit=dev -w backend --include-workspace-root=false --no-audit --no-fund && npm exec -w backend -- prisma generate

FROM node:22-slim
WORKDIR /app/backend
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
# MALLOC_ARENA_MAX: less memory stays reserved after large uploads (worst case 380 instead of 510 MB)
ENV NODE_ENV=production PORT=3000 MALLOC_ARENA_MAX=2
COPY --from=build /app/node_modules /app/node_modules
COPY --from=build /app/dist /app/dist
COPY --from=build /app/backend/package.json ./
COPY --from=build /app/backend/dist ./dist
COPY --from=build /app/backend/prisma ./prisma
COPY --from=build /app/backend/scripts ./scripts
USER node
EXPOSE 3000
# Render free has 512 MB. Node does not always notice, and then cleans up too late.
CMD ["sh", "-c", "node ../node_modules/prisma/build/index.js migrate deploy && exec node --max-old-space-size=256 dist/main"]
