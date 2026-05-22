# Docker image: export and import

This repo’s image bundles the web UI and game server (default HTTP port **3000** inside the container).

## Export the image to a tar (share or archive)

From the project root, after you have built the image (`docker build -t catan .`):

```powershell
docker save catan:latest -o catan-docker-image.tar
```

On Linux or macOS:

```bash
docker save catan:latest -o catan-docker-image.tar
```

- Use any path you like for the `.tar` file.
- The file can be large (hundreds of MB); it is listed in `.gitignore` so it is not committed by default.

## Import the image from a tar (another machine)

Copy `catan-docker-image.tar` to the machine that has Docker, then:

```powershell
docker load -i catan-docker-image.tar
```

```bash
docker load -i catan-docker-image.tar
```

Docker prints the loaded image reference (e.g. `Loaded image: catan:latest`). If the tag differs, either run using that name or retag:

```powershell
docker tag catan:latest catan:local
```

## Run the imported image

```powershell
docker run --rm -p 3000:3000 catan:latest
```

Open **http://localhost:3000** (health check: **http://localhost:3000/health**).

Use a different host port if 3000 is busy:

```powershell
docker run --rm -p 8080:3000 catan:latest
```

## Optional environment variables

| Variable | Purpose |
|----------------|---------|
| `PORT`         | Listen port inside the container (default `3000`). |
| `STATIC_ROOT`  | Directory of the built SPA (default `/app/apps/client/dist`). |
| `GLASSWICK_DB_PATH` | SQLite database file path (default `/data/glasswick.db` — see *Persistent storage on OpenShift* below). |

You normally do not need to change these unless you customize the image.

## Persistent storage on OpenShift

The server stores all rooms and in-progress games in a small SQLite database.
Inside the container that database lives at **`/data/glasswick.db`** — the root
`Dockerfile` declares `VOLUME /data` and sets `GLASSWICK_DB_PATH=/data/glasswick.db`.

`/data` is part of the container's ephemeral layer unless you mount a volume
there, so **without a persistent volume every pod restart or redeploy wipes all
rooms and games.** Attach a PersistentVolumeClaim (PVC) at `/data` to keep them.

### Attach the volume from the OpenShift web console

1. Open the OpenShift web console and select the project (namespace) the app runs in.
2. Open the app's Deployment:
   - **Administrator** perspective → **Workloads → Deployments** → click the deployment.
   - **Developer** perspective → **Topology** → click the app's workload.
3. Choose **Actions ▾ → Add storage**.
4. Select **Create new claim** (or **Use existing claim** to reuse one) and set:
   - **Storage class** — the cluster default is fine.
   - **Access mode** — **ReadWriteOnce (RWO)**.
   - **Size** — the database is tiny; **1 GiB** is plenty.
   - **Name** — e.g. `glasswick-data`.
   - **Mount path** — **`/data`** (must match exactly — this is where the image
     expects the database).
   - Leave **Subpath** blank and **Mount as read-only** unchecked.
5. Click **Save**. OpenShift adds the volume and rolls out a new pod; from then
   on `/data/glasswick.db` survives restarts, redeploys, and version updates.

### Keep the deployment at one replica

SQLite has a single writer, and a `ReadWriteOnce` PVC can only be attached to
one pod at a time. Keep the deployment at **1 replica** — a second pod would
fail to mount the volume or corrupt the database. The image's built-in update
supervisor restarts that single pod in place when a new version ships, so no
scaling is needed for zero-touch updates.

The `Dockerfile` already creates `/data` as group-writable (`chgrp 0`,
`chmod g+rwX`), so it works with OpenShift's arbitrary-UID + `fsGroup` security
model — no extra permission configuration is required.
