/**
 * The fill-in Markdown file for Met descriptions: how it is written, read back
 * and merged into `src/data/art-met-text.json`.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import retiredPastes from "./art-retired-pastes.json" with { type: "json" };

export type MetText = { title: string; text: string };
export type MetTexts = Record<string, MetText>;
export type FillDay = { date: string; id: number; title: string };

const startMarker = (id: number | string) => `<!-- paste ${id} below -->`;
const endMarker = (id: number | string) => `<!-- end ${id} -->`;

const INSTRUCTIONS = `# Daily painting descriptions

How to fill this in:

1. Open a painting's Met link in your browser and copy its description.
2. Paste it on the empty line between the \`paste ... below\` and \`end ...\` comments. Several paragraphs are fine. Leave the two comment lines as they are.
3. Save, then run in the repo: \`pnpm art:import docs/daily-art-text.md\`
4. Commit \`src/data/art-met-text.json\` and deploy.

Empty spots are skipped, so import as often as you like. A blank spot never removes text already imported.
`;

export function renderFillFile(days: FillDay[], existing: MetTexts): string {
  const firstSeen = new Map<number, string>();
  const entries = days.map(({ date, id, title }) => {
    const heading = `## ${date}: ${title.replace(/\s+/g, " ").trim()}`;
    const first = firstSeen.get(id);

    if (first) return `${heading}\n\nRepeat of ${first}. Nothing to paste.\n`;

    firstSeen.set(id, date);

    return [
      heading,
      "",
      `https://www.metmuseum.org/art/collection/search/${id}`,
      "",
      startMarker(id),
      existing[String(id)]?.text.trim() ?? "",
      endMarker(id),
      "",
    ].join("\n");
  });

  return `${INSTRUCTIONS}\n${entries.join("\n")}`;
}

/** Never replaces a file: it may hold hours of pasted text. */
export async function writeNewFile(
  file: string,
  content: string,
): Promise<void> {
  await writeFile(file, content, { flag: "wx" });
}

/**
 * The filled spots only. Throws on a damaged marker rather than silently
 * dropping the text next to it.
 */
export function parseFillFile(markdown: string): MetTexts {
  const source = markdown.replace(/\r\n?/g, "\n");
  const found: MetTexts = {};
  const blocks = source.matchAll(
    /<!-- paste (\d+) below -->([\s\S]*?)<!-- end \1 -->/g,
  );
  const read = new Set<string>();

  for (const block of blocks) {
    const [, id, body] = block;

    if (/<!-- (paste \d+ below|end \d+) -->/.test(body)) {
      throw new Error(`Broken comment lines inside the spot for ${id}`);
    }

    read.add(id);

    const text = body.trim();

    if (!text) continue;

    const heading = source
      .slice(0, block.index)
      .match(/^## \d{4}-\d{2}-\d{2}: .*$/gm)
      ?.at(-1);

    found[id] = { title: heading?.slice(15).trim() ?? "", text };
  }

  for (const [, start, end] of source.matchAll(
    /<!-- (?:paste (\d+) below|end (\d+)) -->/g,
  )) {
    const id = start ?? end;

    if (!read.has(id)) {
      throw new Error(`The spot for ${id} is missing one of its comment lines`);
    }
  }

  return found;
}

const fingerprint = (text: string) =>
  createHash("sha256").update(text.replace(/\s+/g, " ").trim()).digest("hex");

/**
 * Drops pastes that were deliberately replaced by our written text: they are
 * still in the old fill-in file, so a plain re-import would bring them back. An
 * edited paste no longer matches and imports normally.
 */
export function withoutRetired(
  incoming: MetTexts,
  retired: Record<string, string> = retiredPastes,
) {
  const kept: MetTexts = {};
  const skipped: string[] = [];

  for (const [id, entry] of Object.entries(incoming)) {
    if (retired[id] === fingerprint(entry.text)) skipped.push(id);
    else kept[id] = entry;
  }

  return { kept, skipped };
}

/** Adds and updates; never removes. */
export function mergeMetTexts(existing: MetTexts, incoming: MetTexts) {
  const merged: MetTexts = { ...existing };
  let added = 0;
  let updated = 0;

  for (const [id, entry] of Object.entries(incoming)) {
    const before = existing[id];

    if (before?.text === entry.text) continue;

    if (before) updated += 1;
    else added += 1;

    merged[id] = {
      title: entry.title || before?.title || "",
      text: entry.text,
    };
  }

  return { merged, added, updated };
}

export async function importFillFile(
  markdownPath: string,
  jsonPath: string,
  {
    restoreRetired = false,
    retired = undefined as Record<string, string> | undefined,
  } = {},
) {
  const incoming = parseFillFile(await readFile(markdownPath, "utf8"));
  const { kept, skipped } = restoreRetired
    ? { kept: incoming, skipped: [] }
    : withoutRetired(incoming, retired);
  const existing = JSON.parse(await readFile(jsonPath, "utf8")) as MetTexts;
  const { merged, added, updated } = mergeMetTexts(existing, kept);

  // Integer-like keys serialise in ascending order, so reruns are stable.
  if (added || updated) {
    await writeFile(jsonPath, `${JSON.stringify(merged, null, 2)}\n`);
  }

  return {
    filled: Object.keys(incoming).length,
    added,
    updated,
    skipped,
    total: Object.keys(merged).length,
  };
}
