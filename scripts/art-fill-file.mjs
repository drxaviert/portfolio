#!/usr/bin/env node
/**
 * Write a new fill-in Markdown file for the coming days' paintings, prefilled
 * with any text already imported. It refuses to touch an existing file.
 *
 * Usage: pnpm art:fill-file <new path> [--days 365] [--from YYYY-MM-DD]
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { pickDays, utcDateKey } from "./lib/art-pick.mjs";
import { renderFillFile, writeNewFile } from "./lib/art-text-file.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    days: { type: "string", default: "365" },
    from: { type: "string", default: utcDateKey() },
  },
});

if (!positionals[0]) {
  console.error("Usage: pnpm art:fill-file <new path> [--days 365]");
  process.exit(1);
}

const output = path.resolve(
  process.env.INIT_CWD ?? process.cwd(),
  positionals[0],
);

// Checked before the slow part; writeNewFile enforces it again.
if (existsSync(output)) {
  console.error(`${output} already exists. Choose another path.`);
  process.exit(1);
}

const picks = await pickDays(values.from, Number(values.days));
const missing = picks.filter(({ art }) => !art).map(({ date }) => date);

if (missing.length) {
  console.error(`Nothing written; could not resolve: ${missing.join(", ")}`);
  process.exit(1);
}

const existing = JSON.parse(
  await readFile(
    new URL("../src/data/art-met-text.json", import.meta.url),
    "utf8",
  ),
);
const days = picks.map(({ date, art }) => ({
  date,
  id: art.id,
  title: art.title,
}));

await writeNewFile(output, renderFillFile(days, existing));

console.log(
  `${days.length} days, ${new Set(days.map((d) => d.id)).size} unique paintings -> ${output}`,
);
