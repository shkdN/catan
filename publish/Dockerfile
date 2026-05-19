FROM node:20-alpine

ENV NODE_ENV=production \
    GLASSWICK_WATCH_UPDATES=1 \
    GLASSWICK_DB_PATH=/data/glasswick.db \
    HOST=0.0.0.0 \
    PORT=3001 \
    NPM_CONFIG_PREFIX=/home/app/.npm-global \
    PATH=/home/app/.npm-global/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

RUN adduser -D -u 1001 app \
 && mkdir -p /home/app/.npm-global /data \
 && chown -R 1001:0 /home/app /data \
 && chmod -R g+rwX /home/app /data

USER 1001
WORKDIR /home/app

# Mount a PersistentVolumeClaim here so the SQLite DB survives pod restarts.
VOLUME /data

EXPOSE 3001

RUN npm install -g glasswick@latest

ENTRYPOINT ["/bin/sh", "-c", "npm install -g glasswick@latest >/dev/null 2>&1 || true; exec glasswick"]
