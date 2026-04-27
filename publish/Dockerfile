# Container image that runs pebblepost and self-restarts on new releases.
#
# Build:   docker build -t pebblepost:latest .
# Run:     docker run -p 3001:3001 pebblepost:latest
#
# Each container start runs `npm install -g pebblepost@latest` so the running
# pod always boots on the most recent published version. The supervisor inside
# the CLI polls the npm registry every 5 minutes and exits with code 0 when a
# newer version is available; the orchestrator (OpenShift / Kubernetes /
# `docker run --restart=always`) then re-launches the container, which
# re-installs the latest.

FROM node:20-alpine

ENV NODE_ENV=production \
    PEBBLEPOST_WATCH_UPDATES=1 \
    HOST=0.0.0.0 \
    PORT=3001 \
    NPM_CONFIG_PREFIX=/home/app/.npm-global \
    PATH=/home/app/.npm-global/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

# Run as a non-root user. OpenShift overrides UID at runtime, so make the home
# dir group-writable for any UID in the root group (OpenShift convention).
RUN adduser -D -u 1001 app \
 && mkdir -p /home/app/.npm-global \
 && chown -R 1001:0 /home/app \
 && chmod -R g+rwX /home/app

USER 1001
WORKDIR /home/app

EXPOSE 3001

# Pin to latest at image-build time so the image is runnable offline; the
# entrypoint refreshes to the newest version on each start.
RUN npm install -g pebblepost@latest

ENTRYPOINT ["/bin/sh", "-c", "npm install -g pebblepost@latest >/dev/null 2>&1 || true; exec pebblepost"]
