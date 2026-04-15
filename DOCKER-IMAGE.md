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

You normally do not need to change these unless you customize the image.
