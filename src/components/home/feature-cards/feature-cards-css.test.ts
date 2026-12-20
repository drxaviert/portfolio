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

// pf-ay5.26: on the phone stack a face's main-ness is ONE number (`--fc-m`) the
// carousel animates on the step's run. A css transition on the face or title is
// a second clock a finger cannot scrub or cancel, so none may apply there.
describe("phone stack face progress", () => {
  const css = readFileSync(
    join(__dirname, "feature-cards.css"),
    "utf8",
  ).replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = (selector: string) =>
    css
      .split("}")
      .map((block) => block.trim())
      .find((block) => block.startsWith(`${selector} {`)) ?? "";

  it("derives inset, strip, radius and title opacity from --fc-m with no transition", () => {
    const face = rule('.car-row[data-orientation="vertical"] .fc-face');
    for (const prop of ["--fc-i", "--fc-bottom", "--fc-r"])
      expect(face, prop).toMatch(new RegExp(`${prop}: calc\\([^;]*--fc-m`));
    expect(face).toContain("transition: none");

    const title = rule(
      '.car-row[data-orientation="vertical"] .fc-face .fc-title',
    );
    expect(title).toContain("--fc-m");
    expect(title).toContain("transition: none");
  });
});
