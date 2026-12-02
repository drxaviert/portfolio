#!/usr/bin/env node
/**
 * Fold a fresh grounding bundle into the committed label file.
 *
 * The labels in `src/data/art-labels.json` are authored by hand (this script
 * never writes prose). Re-running it after `art-labels-gather.mjs` adds new
 * pool members as `null` labels, keeps every existing label, and normalises
 * `source`/`wikipedia` from the bundle. A null label is intentional: the card
 * falls back to the facts-only line.
 *
 * Usage: node scripts/art-labels-merge.mjs <scratchDir>
 *        (defaults to ART_LABELS_SCRATCH or <tmp>/portfolio-art-labels)
 */

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const scratchDir = path.resolve(
  process.argv[2] || process.env.ART_LABELS_SCRATCH || path.join(tmpdir(), "portfolio-art-labels"),
);
const bundlePath = path.join(scratchDir, "sources.json");
const outputPath = path.resolve("src/data/art-labels.json");

function isWikipediaUrl(value) {
  return typeof value === "string" && /^https:\/\/en\.wikipedia\.org\/wiki\//.test(value);
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

const bundle = await readJson(bundlePath, null);

if (!bundle || !Array.isArray(bundle.sources)) {
  console.error(`No source bundle at ${bundlePath}. Run art-labels-gather.mjs first.`);
  process.exit(1);
}

const current = await readJson(outputPath, { version: 1, labels: {} });
const previous = current.labels ?? {};
const ids = bundle.sources.map((source) => source.id).sort((a, b) => a - b);
const labels = {};
let authored = 0;
let nulls = 0;
let added = 0;

for (const id of ids) {
  const key = String(id);
  const entry = previous[key];
  const wikipedia = isWikipediaUrl(entry?.wikipedia) ? entry.wikipedia : undefined;
  const label = typeof entry?.label === "string" && entry.label.trim() ? entry.label.trim() : null;

  if (!entry) added += 1;
  if (label) authored += 1;
  else nulls += 1;

  labels[key] = label
    ? { label, source: wikipedia ? "met+wikipedia" : "met", ...(wikipedia ? { wikipedia } : {}) }
    : { label: null, source: "met" };
}

const extra = Object.keys(previous).filter((key) => !(key in labels));

if (extra.length > 0) {
  console.warn(
    `keeping ${extra.length} label(s) outside the current pool: ${extra.join(", ")}`,
  );

  for (const key of extra) labels[key] = previous[key];
}

const sorted = Object.fromEntries(
  Object.keys(labels)
    .sort((a, b) => Number(a) - Number(b))
    .map((key) => [key, labels[key]]),
);

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify({ version: 1, labels: sorted }, null, 2)}\n`);

console.log(`sources: ${ids.length}`);
console.log(`authored: ${authored}, null: ${nulls}, newly added as null: ${added}`);
console.log(`wrote ${outputPath}`);
