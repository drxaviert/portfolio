#!/usr/bin/env node
/**
 * List the coming days' paintings that have no entry in
 * `src/data/art-met-text.json`. With `--unwritten`, list only those that also
 * lack an entry in `src/data/art-written-text.json`: the ones to write. The Met
 * page URLs are printed for a person to open; nothing here requests them.
 *
 * Usage: pnpm art:upcoming [--days 30] [--from YYYY-MM-DD] [--unwritten]
 *        pnpm art:missing   (next 60 days, --unwritten)
 */

import { parseArgs } from "node:util";
import {
  metTextFor,
  pickDays,
  utcDateKey,
  writtenTextFor,
} from "./lib/art-pick.mjs";

const { values } = parseArgs({
  options: {
    days: { type: "string", default: "30" },
    from: { type: "string", default: utcDateKey() },
    unwritten: { type: "boolean", default: false },
  },
});
const days = Number(values.days);
const picks = await pickDays(values.from, days);
const unresolved = picks.filter(({ art }) => !art).length;
const rows = picks
  .filter(
    ({ art }) =>
      !art ||
      (!metTextFor(art.id) && !(values.unwritten && writtenTextFor(art.id))),
  )
  .map(({ date, art }) =>
    art
      ? `${date}\t${art.title}\t${art.id}\t${art.sourceUrl}`
      : `${date}\t(could not resolve, run again later)`,
  );

console.log("date\ttitle\tobjectID\tMet page");
console.log(rows.join("\n"));
console.log(
  `\n${rows.length - unresolved} of ${days} days have no ${values.unwritten ? "description (Met or written)" : "Met text"}` +
    (unresolved ? `; ${unresolved} could not be resolved` : ""),
);

if (unresolved) process.exitCode = 1;
