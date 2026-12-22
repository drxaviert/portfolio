import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(join(process.cwd(), "src", path), "utf8").replace(/\r\n/g, "\n");

const reader = read("components/work/reader.css");
const phone = [
  ...reader.matchAll(/@media \(max-width: 767\.98px\) \{([\s\S]*?)\n\}/g),
]
  .map((match) => match[1])
  .join("\n");

describe("phone reading rhythm", () => {
  it("has five gaps on the spacing step: 8, 16, 24, 32, 56", () => {
    const gaps = Object.fromEntries(
      [
        ...read("app/globals.css").matchAll(
          /--gap-([a-z]+): calc\(var\(--spacing\) \* (\d+)\)/g,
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

  it("closes every header, and hangs the Play hairline, on the section gap", () => {
    expect(phone).toMatch(
      /\.wd-band \{\s*margin-bottom: var\(--gap-section\);/,
    );
    expect(phone).toMatch(
      /\.wd-copy-rule \{\s*margin-top: var\(--gap-section\);/,
    );
    // The header's margin has to collapse with the first block's own.
    expect(reader).not.toContain("flow-root");
  });
});
