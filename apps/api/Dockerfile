# syntax=docker/dockerfile:1
#
# Image produksi API. Build dari ROOT repo (monorepo npm workspaces):
#   docker build -f apps/api/Dockerfile -t laundry-api .
#
# Saat start: jalankan migrasi lalu API. Aman karena hanya ada SATU instance
# (Render free tidak punya langkah pre-deploy). Kalau nanti di-scale ke >1 instance,
# pindahkan migrasi ke langkah terpisah — lihat docs/08-deployment.md.

# ── Build ──────────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS build
WORKDIR /app

# openssl untuk Prisma; python3/make/g++ hanya untuk jaga-jaga bila argon2 tidak punya prebuild.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

# Manifest dulu supaya layer npm ci ter-cache selama dependency tidak berubah.
# package.json mobile ikut disalin karena lockfile mereferensikannya, tapi dependency
# mobile (Expo/React Native) TIDAK dipasang: npm ci dibatasi ke workspace api + shared.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --workspace @laundry/shared --workspace @laundry/api

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npm run build -w @laundry/shared \
  && npx --workspace @laundry/api prisma generate \
  && npm run build -w @laundry/api \
  && npm prune --omit=dev --workspace @laundry/shared --workspace @laundry/api

# ── Runtime ────────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS runtime
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/api/package.json apps/api/
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/prisma apps/api/prisma

WORKDIR /app/apps/api
USER node
EXPOSE 3000

CMD ["sh", "-c", "node /app/node_modules/prisma/build/index.js migrate deploy && exec node dist/main"]
