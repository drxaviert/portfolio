import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(process.cwd(), "src");
const read = (path: string) => readFileSync(join(src, path), "utf8");

/** Shipped styles and markup: the /dev prototypes draw their own chrome. */
const shipped = (readdirSync(src, { recursive: true }) as string[])
  .map((path) => path.replace(/\\/g, "/"))
  .filter(
    (path) =>
      /\.(css|tsx?)$/.test(path) &&
      !path.includes(".test.") &&
      !path.startsWith("app/dev") &&
      !path.startsWith("components/dev"),
  );

describe("focus ring", () => {
  const globals = read("app/globals.css");

  it("paints 2px at every fit scale", () => {
    const [, base] = globals.match(
      /--focus-ring-w:\s*calc\(([\d.]+)px \/ var\(--fit-min\)\);/,
    )!;
    const floor = Number(globals.match(/--fit-min:\s*([\d.]+);/)![1]);
    const width = Number(base) / floor;

    // Chrome multiplies by the zoom, then floors to a whole px.
    for (let fit = floor; fit <= 1; fit += 0.001) {
      expect(Math.floor(width * fit)).toBe(2);
    }
  });

  it("has no literal 2px ring that would floor to 1px when scaled", () => {
    const offenders = shipped.filter((path) =>
      /outline: 2px|outline-2(?![\d.])/.test(read(path)),
    );

    expect(offenders).toEqual([]);
  });

  it("gives controls without a rule the shared ring, not the browser's", () => {
    expect(globals).toMatch(
      /:focus-visible \{\s*outline: var\(--focus-ring-w\) solid var\(--primary\);/,
    );
  });
});
