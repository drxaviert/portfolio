import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  join(process.cwd(), "src/components/theme/theme-toggle.css"),
  "utf8",
);

describe("theme segment hit area on touch", () => {
  it("is 44 painted px at the smallest fit", () => {
    expect(css).toMatch(/--segment-hit: calc\(44px \/ var\(--fit-min\)\);/);
    // Short towards the Day phase row (4px), the rest away from it.
    expect(css).toMatch(
      /--reach-far: calc\(var\(--segment-hit\) - 28px - var\(--reach-near\)\);/,
    );
    // The end segments also reach it across, growing away from the track.
    expect(css).toMatch(/first-of-type::before \{\s*left: calc\(34px - /);
    expect(css).toMatch(/last-of-type::before \{\s*right: calc\(34px - /);
  });
});
