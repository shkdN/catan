# CLAUDE.md

## Publishing — what "publish" means in this project

This monorepo is published to npm as a single package called **`pebblepost`**, which bundles the server + built web client into a runnable CLI (`npx pebblepost`). The package source lives under `publish/` (separate from the workspace dev setup).

### Release flow

When the user asks to "publish", "release", "ship a version", or "deploy a new version", they mean:

1. Bump `publish/package.json` `version` field (semver).
2. Commit and push.
3. Create a git tag matching the version: `git tag vX.Y.Z` (the `v` prefix is required).
4. Push the tag: `git push --tags` or `git push origin vX.Y.Z`.

The tag push triggers `.github/workflows/publish.yml`, which builds the package and runs `npm publish`. There is no manual `npm publish` step — the workflow is the only path.

The version in `publish/package.json` and the tag must match. `0.2.0` ↔ `v0.2.0`.

### After publish

OpenShift / Docker pods running pebblepost have a supervisor (`--watch-updates`, default-on in the Dockerfile) that polls `registry.npmjs.org/pebblepost/latest` every 5 min. When a newer version is detected, the process exits cleanly and the orchestrator restarts the pod, which re-runs `npm install -g pebblepost@latest` and starts the new release. No manual deploy.

### Required GitHub secret

`NPM_TOKEN` — npm automation token. Without it, the publish workflow's `npm publish` step fails with 401.

### Caveat: name collisions / unpublishes

If a tag's publish step fails because the version already exists on npm, bump to a higher version and tag again. npm does not allow re-publishing the same `name@version`, and recently-unpublished names can be blocked for 24 hours.

## Project layout

- `apps/client` — React/Vite SPA
- `apps/server` — Express + Socket.IO server (entry: `apps/server/src/index.ts`); supports `STATIC_ROOT`, `PORT`, `HOST` env vars
- `packages/engine` — game logic
- `packages/shared` — shared types/constants
- `publish/` — npm package source: `package.json`, `bin/pebblepost.mjs` (CLI), `scripts/build.mjs` (esbuild bundler), `Dockerfile`
- `.github/workflows/publish.yml` — tag-triggered npm publish workflow

## Common commands

- `pnpm dev` — run client + server + engine in watch mode (local dev)
- `pnpm -w run package:build` — build the publishable package locally into `publish/dist/`
- `pnpm typecheck` — typecheck all workspace packages
