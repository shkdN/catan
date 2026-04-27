# pebblepost

Run the complete multiplayer game (server + web client) on your machine with a single command.

## Quick start

```bash
npx pebblepost
```

Open the printed URL (default `http://localhost:3001`). To play with friends on the same network, share the URL — they'll join the lobby.

## Options

```
pebblepost [options]

  --port <n>            Port to listen on (default 3001)
  --host <addr>         Host/interface to bind (default 0.0.0.0)
  --open                Open the default browser to the game URL on startup
  --watch-updates       Poll the npm registry; exit 0 when a newer version is
                        published so a container orchestrator can restart with
                        the latest release.
  --update-interval <s> Seconds between registry checks (default 300)
  -h, --help            Show help
```

Examples:

```bash
npx pebblepost --port 4000
npx pebblepost --open
npm i -g pebblepost && pebblepost
```

## Hosting on OpenShift / Kubernetes / Docker

The published package ships with a Dockerfile that auto-updates: every container start runs `npm install -g pebblepost@latest`, and the running process polls the registry; when a newer release lands, the process exits cleanly and the orchestrator restarts the pod, picking up the new version.

### Local docker

```bash
docker build -t pebblepost:latest .
docker run -p 3001:3001 --restart=always pebblepost:latest
```

### OpenShift

The simplest path is to use the published Docker image (or build one in-cluster from `docker.io/library/node:20-alpine`).

```bash
oc new-app node:20~https://registry.npmjs.org/ \
  --name=pebblepost \
  --strategy=docker

# Or, against an existing image registry that has the Dockerfile applied:
oc new-app --docker-image=<your-registry>/pebblepost:latest --name=pebblepost
oc expose svc/pebblepost
oc set probe deploy/pebblepost --readiness --get-url=http://:3001/health
oc set probe deploy/pebblepost --liveness  --get-url=http://:3001/health
oc set env  deploy/pebblepost PEBBLEPOST_WATCH_UPDATES=1
```

Notes:
- The default deployment `restartPolicy` of `Always` is required for the auto-update flow.
- The container runs as UID 1001 in group `0`; this is OpenShift-friendly (random UID + root group).
- Set `PEBBLEPOST_UPDATE_INTERVAL` to override the 300-second poll interval.
- The CLI listens on `0.0.0.0` by default so it works inside a pod without extra config.

### Health endpoint

Both readiness and liveness probes can hit `GET /health`, which returns `{"ok":true}`.

## Requirements

- Node.js 18 or newer
