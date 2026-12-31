FROM node:22-alpine AS builder
RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/client/package.json ./apps/client/
COPY apps/server/package.json ./apps/server/
COPY packages/engine/package.json ./packages/engine/
COPY packages/shared/package.json ./packages/shared/

# Hoisted node_modules so COPY to the runner stage keeps valid workspace links.
RUN echo "node-linker=hoisted" > .npmrc

RUN pnpm install --frozen-lockfile --ignore-scripts

COPY . .
RUN pnpm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV STATIC_ROOT=/app/apps/client/dist
# SQLite DB path -- /data is a mounted PVC so the DB survives pod restarts.
ENV CATAN_DB_PATH=/data/catan.db

COPY --from=builder /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --from=builder /app/apps/client/package.json ./apps/client/
COPY --from=builder /app/apps/server/package.json ./apps/server/
COPY --from=builder /app/packages/engine/package.json ./packages/engine/
COPY --from=builder /app/packages/engine/node_modules ./packages/engine/node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/server/node_modules ./apps/server/node_modules
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/packages/engine/dist ./packages/engine/dist
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/client/dist ./apps/client/dist

# Persistent dir for the SQLite DB. Group-writable so OpenShift's
# arbitrary-UID + GID-0 + fsGroup model can write to a mounted PVC.
RUN mkdir -p /data && chgrp -R 0 /data && chmod -R g+rwX /data

# Mount a PersistentVolumeClaim here so the DB survives pod restarts.
VOLUME /data

EXPOSE 3000
CMD ["node", "apps/server/dist/index.js"]
