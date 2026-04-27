#!/usr/bin/env node
// Build the publishable package: bundle the server, copy the built client,
// and stage everything under publish/dist for `npm publish`.
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const publishDir = resolve(here, "..");
const repoRoot = resolve(publishDir, "..");
const distDir = resolve(publishDir, "dist");
const clientOutDir = resolve(distDir, "client");
const serverOutFile = resolve(distDir, "server.mjs");
const serverEntry = resolve(repoRoot, "apps", "server", "src", "index.ts");
const clientBuildDir = resolve(repoRoot, "apps", "client", "dist");

function run(cmd, opts = {}) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: "inherit", cwd: repoRoot, ...opts });
}

console.log("[1/4] Building workspace packages (shared, engine, client, server)...");
run("pnpm build");

console.log("[2/4] Cleaning publish/dist...");
rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

console.log("[3/4] Bundling server with esbuild...");
const esbuild = await import("esbuild");
await esbuild.build({
  entryPoints: [serverEntry],
  outfile: serverOutFile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node18",
  external: ["express", "cors", "socket.io"],
  banner: {
    js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
  },
  logLevel: "info",
});

console.log("[4/4] Copying built client into publish/dist/client...");
if (!existsSync(clientBuildDir)) {
  throw new Error(`Client build not found at ${clientBuildDir}`);
}
cpSync(clientBuildDir, clientOutDir, { recursive: true });

console.log("\nDone. Package staged at:");
console.log(`  ${publishDir}`);
console.log("\nNext:");
console.log("  cd publish && npm pack       # produce a tarball for local testing");
console.log("  cd publish && npm publish    # publish to npm (requires login + name available)");
