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

  // pf-ay5.27: the stack crops a card entering main from the top, so the top
  // inset is measured from the visible edge (crop + --fc-i) like the other three.
  it("adds the stack's crop to the clip's top cut and the hairline", () => {
    const flat = css.replace(/\s+/g, " ");
    expect(flat).toMatch(
      /--fc-crop: max\(0px, calc\(var\(--car-wide[^;]*100cqh/,
    );
    expect(flat).toContain("--fc-top: calc(var(--fc-crop) + var(--fc-i))");
    expect(flat).toContain("clip-path: inset( var(--fc-top) var(--fc-i)");
    expect(flat).toContain("inset: var(--fc-top) var(--fc-i)");
  });

  // pf-ay5.28: the backward step's entering card is a seam copy whose face
  // mounts after the step starts; its face follows the slide's --fc-sm.
  it("lets a seam copy's face follow its slide's main-ness, over data-main", () => {
    const flat = css.replace(/\s+/g, " ");
    expect(flat).toContain(
      '.car-row[data-orientation="vertical"] .car-slide[data-ghost] .fc-face { --fc-m: var(--fc-sm); }',
    );
    expect(flat).toMatch(
      /@property --fc-sm \{ syntax: "<number>"; inherits: true;/,
    );
  });
});
