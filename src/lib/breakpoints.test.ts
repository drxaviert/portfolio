import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { BP, mq, SHORT_STACK_H } from "./breakpoints";
import { MOBILE_STACK } from "./home-frames";

const globals = readFileSync(
  join(process.cwd(), "src/app/globals.css"),
  "utf8",
);

describe("breakpoints", () => {
  it("matches the Tailwind @theme tokens in globals.css", () => {
    expect(globals).toContain(`--breakpoint-md: ${BP.md}px;`);
    expect(globals).toContain(`--breakpoint-lg: ${BP.lg}px;`);
    expect(globals).toContain(`--breakpoint-xl: ${BP.xl}px;`);
  });

  it("builds queries that split at a fractional width", () => {
    expect(mq.belowMd).toBe("(max-width: 767.98px)");
    expect(mq.md).toBe("(min-width: 768px)");
    expect(mq.belowLg).toBe("(max-width: 1023.98px)");
    expect(mq.lg).toBe("(min-width: 1024px)");
    expect(mq.belowXl).toBe("(max-width: 1279.98px)");
    expect(mq.xl).toBe("(min-width: 1280px)");
  });
});

// The phone home scrolls once the stack is at its floor; the drag rule in
// home-carousel.css and carousel-swipe.ts turns on the same line.
describe("shortStack", () => {
  it("is where the stack stops shrinking, and css repeats the query", () => {
    expect(SHORT_STACK_H).toBe(MOBILE_STACK.minH + MOBILE_STACK.reserve);
    const css = readFileSync(
      join(process.cwd(), "src/components/home/carousel/home-carousel.css"),
      "utf8",
    );
    const heights = [...css.matchAll(/@media \(max-height:[^{]*\)/g)];
    expect(heights.map(([query]) => query)).toEqual([
      `@media ${mq.shortStack}`,
    ]);
  });
});

// Scan every non-dev stylesheet so a hand-typed breakpoint cannot drift.
function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return path.replaceAll("\\", "/").endsWith("src/app/dev")
        ? []
        : cssFiles(path);
    }
    return entry.name.endsWith(".css") ? [path] : [];
  });
}

const root = join(process.cwd(), "src");
const sheets = cssFiles(root).map((path) => ({
  file: relative(root, path).replaceAll("\\", "/"),
  css: readFileSync(path, "utf8"),
}));

const ALLOWED = new Set([
  "767.98px",
  "768px",
  "1023.98px",
  "1024px",
  "1279.98px",
  "1280px",
  "56rem",
]);

// Mobile-only rules that sit below the 768 split on purpose.
const MOBILE_ONLY: Record<string, string[]> = {
  "components/canvas/focus-viewer.css": ["640px"],
  "components/work/canvas-reader.css": ["560px"],
  "components/media/video-controls.css": ["480px", "360px"],
};

describe("breakpoint literals in CSS", () => {
  it("finds the stylesheets", () => {
    expect(sheets.length).toBeGreaterThan(10);
  });

  it("has no drifted literals", () => {
    for (const { file, css } of sheets) {
      for (const bad of ["max-width: 767px", "48rem", "80rem"]) {
        expect(css.includes(bad), `${file} contains ${bad}`).toBe(false);
      }
    }
  });

  it("uses only allowed width media query values", () => {
    for (const { file, css } of sheets) {
      const extra = MOBILE_ONLY[file] ?? [];
      for (const [query] of css.matchAll(/@media[^{]*/g)) {
        for (const [, value] of query.matchAll(
          /(?:min|max)-width:\s*([\d.]+(?:px|rem))/g,
        )) {
          const ok = ALLOWED.has(value) || extra.includes(value);
          expect(ok, `${file} uses width ${value}`).toBe(true);
        }
      }
    }
  });
});
