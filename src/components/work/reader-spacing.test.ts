import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(join(process.cwd(), "src", path), "utf8").replace(/\r\n/g, "\n");

const phoneOf = (css: string) =>
  [...css.matchAll(/@media \(max-width: 767\.98px\) \{([\s\S]*?)\n\}/g)]
    .map((match) => match[1])
    .join("\n");

const reader = read("components/work/reader.css");
const header = read("components/work/page-header.css");
const phone = phoneOf(reader);
/** Top-level rules only: what a phone falls back to outside the blocks above. */
const base = reader.replace(/@media[^{]*\{[\s\S]*?\n\}/g, "");

describe("phone reading rhythm", () => {
  it("has five gaps on the spacing step: 8, 16, 24, 32, 56", () => {
    const gaps = Object.fromEntries(
      [
        ...read("app/globals.css").matchAll(
          /--gap-([a-z]+):\s*calc\(\s*var\(--spacing\)\s*\*\s*(\d+)\s*\)/g,
        ),
      ].map(([, name, steps]) => [name, Number(steps) * 4]),
    );

    expect(gaps).toEqual({
      label: 8,
      text: 16,
      figure: 24,
      section: 32,
      page: 56,
    });
  });

  it("maps every reader step onto one of them below 768", () => {
    const steps = new Set(
      [...reader.matchAll(/^ {2}(--reader-gap-[\w]+): \d+px;/gm)].map(
        (match) => match[1],
      ),
    );
    expect(steps.size).toBe(10);

    for (const step of steps) {
      expect(phone, step).toMatch(
        new RegExp(`${step}: var\\(--gap-(label|text|figure|section|page)\\);`),
      );
    }
  });

  it("stacks rows on the figure gap", () => {
    expect(phone).toMatch(
      /\.wd-fig-row\[data-cols="3"\] \{[^}]*gap: var\(--reader-gap-fig\);/,
    );
    expect(phone).toMatch(
      /\.wd-fig-row\[data-masonry\] \{[^}]*gap: var\(--reader-gap-fig\);/,
    );
  });

  it("gives a lone figure and a row the same gap, and a row's figures no second one", () => {
    expect(base).toMatch(
      /\n\.wd-fig \{[^}]*margin: var\(--reader-gap-fig\) 0 0;/,
    );
    expect(base).toMatch(
      /\n\.wd-fig-row \{[^}]*margin-top: var\(--reader-gap-fig\);/,
    );
    expect(base).toMatch(/\n\.wd-fig-row > \.wd-fig \{\s*margin-top: 0;/);
    expect(base).toMatch(/\n\.wd-masonry-cell > \.wd-fig \{\s*margin-top: 0;/);
    // A phone re-times the step (above), never one figure's own margin.
    expect(phone).not.toMatch(/\.wd-(fig|masonry-cell)[^{}]*\{[^}]*margin/);
  });

  it("closes every header on the section gap, from the shared header alone", () => {
    expect(phoneOf(header)).toMatch(
      /\.wd-page-header \{\s*margin-bottom: var\(--page-header-gap, var\(--gap-section\)\);/,
    );
    // /about names a closer step through that variable (page-header.test.tsx).
    for (const [path, name] of [
      ["components/work/reader.css", "wd-band"],
      ["components/about/about-reader.css", "about-header"],
      ["components/work/work-index.css", "wd-index-header"],
      ["components/work/work-list.css", "wd-index-header"],
      ["components/system/message-screen.css", "wd-page-header"],
    ]) {
      expect(phoneOf(read(path)), path).not.toMatch(
        new RegExp(`\\.${name}\\b[^{}]*\\{[^}]*margin(-bottom|-block)?:`),
      );
    }
    expect(phone).toMatch(
      /\.wd-copy-rule \{\s*margin-top: var\(--gap-section\);/,
    );
  });

  it("keeps the prose a plain block, so the header's gap swallows the first block's", () => {
    // Any other display stops the two margins collapsing: 32 becomes 56.
    for (const css of [base, phone]) {
      expect(css).not.toMatch(/\.wd-prose(-case)? \{[^}]*display:/);
    }
    expect(reader).not.toContain("flow-root");
  });
});
