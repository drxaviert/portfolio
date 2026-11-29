import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "art-card.css"), "utf8");
const promotedRules = [
  ...css.matchAll(/([^{}]+)\{([^{}]*will-change:\s*transform[^{}]*)\}/g),
].map(([, selector]) => selector);

describe("shred layer promotion", () => {
  it("promotes only the swaying joints, not every segment", () => {
    const segmentRules = promotedRules.filter((selector) =>
      selector.includes(".shred-strip-segment"),
    );

    expect(segmentRules.length).toBeGreaterThan(0);
    for (const selector of segmentRules) {
      expect(selector).toMatch(/\.shred-strip-segment\[data-joint\]/);
    }
  });

  it.each([
    ".art-card-canvas",
    ".shred-strip-track",
    ".shred-strip-segment[data-joint]",
  ])(
    "keeps %s promoted in every non-idle phase, so the jam settles without a re-raster pop",
    (target) => {
      expect(
        promotedRules.some(
          (selector) =>
            selector.includes(target) &&
            selector.includes(':not([data-shred-phase="idle"])'),
        ),
      ).toBe(true);
    },
  );
});
