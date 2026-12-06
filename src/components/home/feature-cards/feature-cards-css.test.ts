import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// pf-3x9.47: [data-fc] wraps the whole homepage, so a bare `[data-fc] .ring-host`
// rule also hit the top-row cards (now playing, art card) and stripped their
// surface and shadow. Every rule that fades ring layers must stay on the
// carousel row.
describe("feature-cards.css scoping", () => {
  const css = readFileSync(
    join(__dirname, "feature-cards.css"),
    "utf8",
  ).replace(/\/\*[\s\S]*?\*\//g, "");

  it("never targets .ring-host or the peek surface outside .car-row", () => {
    const selectors = css
      .split(/[{}]/)
      .map((s) => s.trim().replace(/\s+/g, " "))
      .filter(
        (s) => /\[data-fc\]/.test(s) && /ring-host|data-peek-surface/.test(s),
      );

    expect(selectors.length).toBeGreaterThan(0);
    for (const sel of selectors) {
      expect(sel.match(/\[data-fc\](?! \.car-row[ [])/g), sel).toBeNull();
    }
  });
});
