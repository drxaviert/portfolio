import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  importFillFile,
  parseFillFile,
  renderFillFile,
  writeNewFile,
} from "./lib/art-text-file.ts";

const days = [
  { date: "2026-12-10", id: 679844, title: "Fish Market" },
  { date: "2026-12-11", id: 437971, title: "The Young Virgin" },
  { date: "2026-12-12", id: 679844, title: "Fish Market" },
];
const existing = { "679844": { title: "Fish Market", text: "About fish." } };
const blank = renderFillFile(days, existing);

/** Type into the empty spot, as the owner would. */
function paste(markdown: string, id: number, text: string): string {
  return markdown.replace(
    `<!-- paste ${id} below -->\n\n`,
    `<!-- paste ${id} below -->\n${text}\n`,
  );
}

async function workspace(markdown: string, json: object = existing) {
  const dir = await mkdtemp(path.join(tmpdir(), "art-text-"));
  const md = path.join(dir, "fill.md");
  const data = path.join(dir, "met.json");

  await writeFile(md, markdown);
  await writeFile(data, `${JSON.stringify(json, null, 2)}\n`);

  return { md, data };
}

const read = async (file: string) => JSON.parse(await readFile(file, "utf8"));

describe("fill file", () => {
  it("gives each painting one spot, prefilled, and marks repeats", () => {
    expect(blank.match(/<!-- paste \d+ below -->/g)).toHaveLength(2);
    expect(blank).toContain(
      "## 2026-12-12: Fish Market\n\nRepeat of 2026-12-10",
    );
    expect(blank).toContain(
      "https://www.metmuseum.org/art/collection/search/437971",
    );
    expect(parseFillFile(blank)).toEqual(existing);
  });

  it("keeps multi-line paragraphs, with Windows line endings too", () => {
    const filled = paste(blank, 437971, "First.\n\nSecond line\nthird.");

    expect(parseFillFile(filled.replace(/\n/g, "\r\n"))["437971"]).toEqual({
      title: "The Young Virgin",
      text: "First.\n\nSecond line\nthird.",
    });
  });

  it.each(["<!-- end 437971 -->", "<!-- paste 437971 below -->"])(
    "refuses a file that lost %s",
    (marker) => {
      const damaged = paste(blank, 437971, "Text.").replace(marker, "");

      expect(() => parseFillFile(damaged)).toThrow("437971");
    },
  );

  it("never overwrites a file holding pasted text", async () => {
    const filled = paste(blank, 437971, "Hours of work.");
    const { md } = await workspace(filled);

    await expect(writeNewFile(md, blank)).rejects.toThrow("EEXIST");
    expect(await readFile(md, "utf8")).toBe(filled);
  });
});

describe("import", () => {
  it("adds filled spots and is a no-op the second time", async () => {
    const { md, data } = await workspace(paste(blank, 437971, "A virgin."));

    expect(await importFillFile(md, data)).toMatchObject({
      added: 1,
      updated: 0,
      total: 2,
    });

    const once = await readFile(data, "utf8");

    expect(await importFillFile(md, data)).toMatchObject({
      added: 0,
      updated: 0,
    });
    expect(await readFile(data, "utf8")).toBe(once);
  });

  it("never erases an entry with a blank or absent spot", async () => {
    const emptied = blank.replace("About fish.", "   \n\t");
    const json = { ...existing, "5": { title: "Elsewhere", text: "Kept." } };
    const { md, data } = await workspace(emptied, json);

    expect(await importFillFile(md, data)).toMatchObject({ filled: 0 });
    expect(await read(data)).toEqual(json);
  });

  it("takes an edited paragraph", async () => {
    const { md, data } = await workspace(
      blank.replace("About fish.", "About more fish."),
    );

    expect(await importFillFile(md, data)).toMatchObject({ updated: 1 });
    expect((await read(data))["679844"].text).toBe("About more fish.");
  });

  it("skips a retired paste, but takes an edit of it or a forced restore", async () => {
    const retired = {
      "437971": createHash("sha256").update("Old paste.").digest("hex"),
    };
    const old = await workspace(paste(blank, 437971, "Old  paste."));

    expect(await importFillFile(old.md, old.data, { retired })).toMatchObject({
      added: 0,
      skipped: ["437971"],
    });
    expect(await read(old.data)).toEqual(existing);
    expect(
      await importFillFile(old.md, old.data, {
        retired,
        restoreRetired: true,
      }),
    ).toMatchObject({ added: 1, skipped: [] });

    const edited = await workspace(paste(blank, 437971, "New paste."));

    expect(
      await importFillFile(edited.md, edited.data, { retired }),
    ).toMatchObject({ added: 1, skipped: [] });
  });
});
