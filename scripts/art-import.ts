#!/usr/bin/env node
/**
 * Read the filled Markdown file into `src/data/art-met-text.json`.
 *
 * Usage: pnpm art:import <path>
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { importFillFile } from "./lib/art-text-file.ts";

const input = process.argv[2];

if (!input) {
  console.error("Usage: pnpm art:import <path to the filled .md file>");
  process.exit(1);
}

const jsonPath = fileURLToPath(
  new URL("../src/data/art-met-text.json", import.meta.url),
);
// pnpm runs scripts from the package root; resolve from where it was typed.
const markdownPath = path.resolve(process.env.INIT_CWD ?? process.cwd(), input);
const { filled, added, updated, total } = await importFillFile(
  markdownPath,
  jsonPath,
);

console.log(
  `${filled} filled spots: ${added} added, ${updated} updated, ${total} entries in art-met-text.json`,
);
