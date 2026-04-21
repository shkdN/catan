#!/usr/bin/env node
// Generates all UI assets listed in ASSETS.md via Google's Imagen API ("Nano Banana Pro").
//
// Usage:
//   GEMINI_API_KEY=sk-... node scripts/generate-assets.mjs            # generate missing
//   GEMINI_API_KEY=sk-... node scripts/generate-assets.mjs --force    # regenerate all
//   GEMINI_API_KEY=sk-... node scripts/generate-assets.mjs --phase 1  # just phase 1
//   GEMINI_API_KEY=sk-... node scripts/generate-assets.mjs --only 6,7 # specific asset numbers
//   GEMINI_API_KEY=sk-... node scripts/generate-assets.mjs --dry      # print plan only
//
// Requires Node 18+ (built-in fetch).

import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const ASSETS_MD = join(REPO_ROOT, "ASSETS.md");

const MODEL = process.env.GEMINI_IMAGE_MODEL ?? "imagen-4.0-generate-001";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function parseArgs(argv) {
  const args = { force: false, dry: false, phase: null, only: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--force") args.force = true;
    else if (a === "--dry") args.dry = true;
    else if (a === "--phase") args.phase = Number(argv[++i]);
    else if (a === "--only") args.only = new Set(argv[++i].split(",").map((n) => Number(n.trim())));
  }
  return args;
}

function pickAspect(pathLower, dims) {
  // Map a target size to the closest Imagen-supported aspect ratio.
  const [w, h] = dims;
  if (!w || !h) return "1:1";
  const r = w / h;
  const candidates = [
    { name: "1:1", r: 1 },
    { name: "16:9", r: 16 / 9 },
    { name: "9:16", r: 9 / 16 },
    { name: "4:3", r: 4 / 3 },
    { name: "3:4", r: 3 / 4 },
  ];
  let best = candidates[0];
  let bestDiff = Math.abs(Math.log(r / best.r));
  for (const c of candidates.slice(1)) {
    const d = Math.abs(Math.log(r / c.r));
    if (d < bestDiff) {
      best = c;
      bestDiff = d;
    }
  }
  return best.name;
}

function parseAssets(md) {
  // Each asset block looks like:
  //   ### N. `path/to/file.ext` — WxH[, notes]
  //   (blank)
  //   > prompt text, possibly on multiple `>` lines
  const blocks = [];
  const lines = md.split(/\r?\n/);
  let phase = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const phaseMatch = line.match(/^##\s+Phase\s+(\d+)/i);
    if (phaseMatch) {
      phase = Number(phaseMatch[1]);
      continue;
    }
    const header = line.match(/^###\s+(\d+)\.\s+`([^`]+)`\s*[—-]\s*(.*)$/);
    if (!header) continue;
    const id = Number(header[1]);
    const path = header[2].trim();
    const meta = header[3].trim();
    const dimsMatch = meta.match(/(\d+)\s*[x×]\s*(\d+)/i);
    const dims = dimsMatch ? [Number(dimsMatch[1]), Number(dimsMatch[2])] : [null, null];
    const promptLines = [];
    for (let j = i + 1; j < lines.length; j++) {
      const l = lines[j];
      if (/^###\s+\d+\./.test(l)) break;
      if (/^##\s+Phase/i.test(l)) break;
      if (/^---\s*$/.test(l)) break;
      if (l.startsWith("> ")) promptLines.push(l.slice(2));
      else if (l === ">") promptLines.push("");
    }
    blocks.push({
      id,
      phase,
      path,
      dims,
      prompt: promptLines.join(" ").replace(/\s+/g, " ").trim(),
      aspect: pickAspect(path.toLowerCase(), dims),
    });
  }
  return blocks;
}

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function generateOne(asset, apiKey) {
  const url = `${API_BASE}/${MODEL}:predict?key=${encodeURIComponent(apiKey)}`;
  const body = {
    instances: [{ prompt: asset.prompt }],
    parameters: {
      sampleCount: 1,
      aspectRatio: asset.aspect,
      personGeneration: "allow_adult",
    },
  };
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Imagen HTTP ${res.status}: ${txt.slice(0, 400)}`);
  }
  const json = await res.json();
  const pred = json?.predictions?.[0];
  const b64 = pred?.bytesBase64Encoded ?? pred?.image?.bytesBase64Encoded;
  if (!b64) throw new Error(`Imagen returned no image: ${JSON.stringify(json).slice(0, 400)}`);
  return Buffer.from(b64, "base64");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (!apiKey && !args.dry) {
    console.error("Missing GEMINI_API_KEY (or GOOGLE_API_KEY). Aborting.");
    console.error("Hint: GEMINI_API_KEY=xxxx node scripts/generate-assets.mjs --dry");
    process.exit(1);
  }

  const md = await readFile(ASSETS_MD, "utf8");
  const assets = parseAssets(md);
  if (!assets.length) {
    console.error(`No assets parsed from ${ASSETS_MD}`);
    process.exit(1);
  }

  const selected = assets.filter((a) => {
    if (args.phase != null && a.phase !== args.phase) return false;
    if (args.only && !args.only.has(a.id)) return false;
    return true;
  });

  console.log(`Parsed ${assets.length} assets; ${selected.length} selected.`);
  if (args.dry) {
    for (const a of selected) {
      console.log(`  #${a.id} [${a.aspect}] ${a.path}  (${a.dims.join("×")})`);
    }
    return;
  }

  let done = 0;
  let skipped = 0;
  let failed = 0;
  for (const a of selected) {
    const out = join(REPO_ROOT, a.path);
    if (!args.force && (await exists(out))) {
      console.log(`·  skip #${a.id} ${a.path} (exists)`);
      skipped++;
      continue;
    }
    process.stdout.write(`▶  #${a.id} ${a.path} [${a.aspect}] … `);
    try {
      const buf = await generateOne(a, apiKey);
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, buf);
      console.log(`ok (${buf.length.toLocaleString()} bytes)`);
      done++;
    } catch (err) {
      console.log(`FAIL`);
      console.error(`   ${err instanceof Error ? err.message : String(err)}`);
      failed++;
    }
  }
  console.log(`\nDone: ${done} generated, ${skipped} skipped, ${failed} failed.`);
  if (failed > 0) process.exit(2);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
