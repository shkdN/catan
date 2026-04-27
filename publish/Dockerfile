FROM node:20-alpine

ENV NODE_ENV=production \
    PEBBLEPOST_WATCH_UPDATES=1 \
    HOST=0.0.0.0 \
    PORT=3001 \
    NPM_CONFIG_PREFIX=/home/app/.npm-global \
    PATH=/home/app/.npm-global/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

RUN adduser -D -u 1001 app \
 && mkdir -p /home/app/.npm-global \
 && chown -R 1001:0 /home/app \
 && chmod -R g+rwX /home/app

USER 1001
WORKDIR /home/app

EXPOSE 3001

RUN npm install -g pebblepost@latest

ENTRYPOINT ["/bin/sh", "-c", "npm install -g pebblepost@latest >/dev/null 2>&1 || true; exec pebblepost"]
