/**
 * Loads `.env` into process.env *before* anything else runs. Imported as the
 * very first import in index.ts so that env-driven config (AI bot endpoint,
 * PORT, HOST, etc.) is populated before any module reads it.
 *
 * Search order:
 *   1. Process cwd (covers `pnpm dev` from the repo root and a built server
 *      from anywhere — users normally drop `.env` next to where they run).
 *   2. Walk up to 6 parents looking for `.env` (covers `cd apps/server &&
 *      pnpm dev` and similar nested launches in this monorepo).
 *
 * Uses Node's built-in `process.loadEnvFile` (Node ≥ 20.12). No dependency
 * on `dotenv`. Swallows the "file not found" case silently — running without
 * a `.env` is a perfectly valid configuration.
 */
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

function findEnvFile(): string | null {
  const tried = new Set<string>();
  let dir = process.cwd();
  for (let i = 0; i < 7; i++) {
    if (tried.has(dir)) break;
    tried.add(dir);
    const candidate = resolve(dir, ".env");
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

const envPath = findEnvFile();
if (envPath) {
  try {
    process.loadEnvFile(envPath);
  } catch (err) {
    console.warn(`[catan] failed to load ${envPath}:`, (err as Error).message);
  }
}
