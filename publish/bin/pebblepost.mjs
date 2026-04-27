#!/usr/bin/env node
// pebblepost CLI: serves the prebuilt web client and websocket game server
// from a single Node process.
//
// With --watch-updates (or PEBBLEPOST_WATCH_UPDATES=1), the CLI runs as a
// supervisor that periodically polls the npm registry. When a newer version
// of pebblepost is published, the supervisor exits with code 0 so the
// container orchestrator (e.g. OpenShift) restarts the pod, which re-installs
// the latest version on startup.

import { parseArgs } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(here, "..", "package.json"), "utf8"));

const HELP = `pebblepost v${pkg.version}

Run the complete game (server + web client) on your machine.

Usage:
  pebblepost [options]

Options:
  --port <n>            Port to listen on (default 3001, or PORT env)
  --host <addr>         Host/interface to bind (default 0.0.0.0)
  --open                Open the game in your default browser on startup
  --watch-updates       Poll the npm registry; exit 0 when a newer version is
                        published so the container orchestrator can restart
                        with the new release. Also enabled by setting
                        PEBBLEPOST_WATCH_UPDATES=1.
  --update-interval <s> Seconds between registry checks (default 300)
  -h, --help            Show this help
`;

let parsed;
try {
  parsed = parseArgs({
    options: {
      port: { type: "string" },
      host: { type: "string" },
      open: { type: "boolean", default: false },
      "watch-updates": { type: "boolean", default: false },
      "update-interval": { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
  });
} catch (err) {
  console.error(err.message);
  console.error(HELP);
  process.exit(2);
}

if (parsed.values.help) {
  process.stdout.write(HELP);
  process.exit(0);
}

const port = parsed.values.port ?? process.env.PORT ?? "3001";
const host = parsed.values.host ?? process.env.HOST ?? "0.0.0.0";
const watchUpdates =
  parsed.values["watch-updates"] || process.env.PEBBLEPOST_WATCH_UPDATES === "1";
const updateIntervalSec = Number(
  parsed.values["update-interval"] ?? process.env.PEBBLEPOST_UPDATE_INTERVAL ?? "300",
);

process.env.PORT = String(port);
process.env.HOST = host;
process.env.STATIC_ROOT = resolve(here, "..", "dist", "client");

const url = `http://${host === "0.0.0.0" ? "localhost" : host}:${port}`;

if (watchUpdates) {
  startUpdateWatcher();
}

if (parsed.values.open) {
  setTimeout(() => openBrowser(url), 600);
}

await import(pathToFileURL(resolve(here, "..", "dist", "server.mjs")).href);

function startUpdateWatcher() {
  const intervalMs = Math.max(30, updateIntervalSec) * 1000;
  console.log(
    `[pebblepost] update watcher enabled (current=${pkg.version}, interval=${updateIntervalSec}s)`,
  );
  const tick = async () => {
    try {
      const latest = await fetchLatestVersion(pkg.name);
      if (latest && isNewer(latest, pkg.version)) {
        console.log(
          `[pebblepost] new version detected: ${latest} (running ${pkg.version}). Exiting for restart.`,
        );
        process.exit(0);
      }
    } catch (err) {
      console.warn(`[pebblepost] update check failed: ${err?.message ?? err}`);
    }
  };
  setTimeout(tick, intervalMs).unref();
  setInterval(tick, intervalMs).unref();
}

async function fetchLatestVersion(name) {
  const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`registry HTTP ${res.status}`);
  const body = await res.json();
  return typeof body?.version === "string" ? body.version : null;
}

function isNewer(a, b) {
  const pa = a.split(".").map((n) => Number(n));
  const pb = b.split(".").map((n) => Number(n));
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

function openBrowser(target) {
  const platform = process.platform;
  try {
    if (platform === "win32") {
      spawn("cmd", ["/c", "start", "", target], { detached: true, stdio: "ignore" }).unref();
    } else if (platform === "darwin") {
      spawn("open", [target], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [target], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
    // best-effort
  }
}
