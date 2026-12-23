import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import artWrittenText from "@/data/art-written-text.json";

const straight = /\p{L}'\p{L}|\p{L}' /u;

/** Visible copy uses the curly apostrophe throughout (pf-h2p.60). */
describe("apostrophes", () => {
  it.each(["work", "play"])("content/%s", (folder) => {
    const dir = join(process.cwd(), "content", folder);
    const offenders = readdirSync(dir)
      .filter((file) => file.endsWith(".mdx"))
      .filter((file) => straight.test(readFileSync(join(dir, file), "utf8")));

    expect(offenders).toEqual([]);
  });

  it("the written painting texts", () => {
    const offenders = Object.entries(artWrittenText)
      .filter(([, entry]) => straight.test(entry.text))
      .map(([id]) => id);

    expect(offenders).toEqual([]);
  });
});
