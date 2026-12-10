#!/usr/bin/env node
/**
 * Read the filled Markdown file into `src/data/art-met-text.json`.
 *
 * Usage: pnpm art:import <path> [--restore-retired]
 *
 * Pastes that were replaced by our written text are skipped and listed, unless
 * --restore-retired is given.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { importFillFile } from "./lib/art-text-file.ts";

const args = process.argv.slice(2);
const restoreRetired = args.includes("--restore-retired");
const input = args.find((arg) => !arg.startsWith("--"));

if (!input) {
  console.error("Usage: pnpm art:import <path to the filled .md file>");
  process.exit(1);
}

const jsonPath = fileURLToPath(
  new URL("../src/data/art-met-text.json", import.meta.url),
);
// pnpm runs scripts from the package root; resolve from where it was typed.
const markdownPath = path.resolve(process.env.INIT_CWD ?? process.cwd(), input);
const { filled, added, updated, skipped, total } = await importFillFile(
  markdownPath,
  jsonPath,
  { restoreRetired },
);

console.log(
  `${filled} filled spots: ${added} added, ${updated} updated, ${total} entries in art-met-text.json`,
);

if (skipped.length) {
  console.log(
    `Skipped ${skipped.length} old pastes that were replaced by our written text: ${skipped.join(", ")}.\n` +
      "To show them again, rerun with --restore-retired.",
  );
}
