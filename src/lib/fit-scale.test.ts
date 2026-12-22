import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFitScale } from "./fit-scale";

const read = (...parts: string[]) =>
  readFileSync(join(process.cwd(), ...parts), "utf8");

afterEach(() => vi.restoreAllMocks());

describe("readFitScale", () => {
  const withScale = (scale: string) =>
    vi
      .spyOn(window, "getComputedStyle")
      .mockReturnValue({ scale } as CSSStyleDeclaration);

  it("reads the computed scale of the element", () => {
    withScale("0.89");
    expect(readFitScale(document.body)).toBe(0.89);
  });

  it("falls back to the computed zoom when scale is none (the drawer layer, pf-3x9.123)", () => {
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      scale: "none",
      zoom: "0.89",
    } as CSSStyleDeclaration);
    expect(readFitScale(document.body)).toBe(0.89);
  });

  it("takes the x of a two-value scale", () => {
    withScale("0.9 0.9");
    expect(readFitScale(document.body)).toBe(0.9);
  });

  it("is 1 for none, junk, no element, or a non-positive value", () => {
    withScale("none");
    expect(readFitScale(document.body)).toBe(1);
    withScale("0");
    expect(readFitScale(document.body)).toBe(1);
    expect(readFitScale(null)).toBe(1);
  });
});

describe("the fit-scale primitive", () => {
  it("scales the non-scrolling fit surfaces and the reader dock with one rule, not zoom", () => {
    const globals = read("src", "app", "globals.css");
    const rule = globals.match(
      /@media \(min-width: 768px\) \{\s*\.wd-work-thumb-clip,\s*\.play-lab-content,\s*\.wd-message-column,\s*\.wd-nav-dock\[data-nav-state="reader"\]\s*\{([^}]*)\}/,
    );

    expect(rule?.[1]).toMatch(/scale:\s*var\(--fit\);/);
    expect(rule?.[1]).toMatch(
      /transform-origin:\s*var\(--fit-origin,\s*0 0\);/,
    );
  });

  it("no fit surface still uses zoom: var(--fit)", () => {
    for (const file of [
      ["components", "work", "hover-thumb.css"],
      ["components", "play", "play-lab.css"],
      ["components", "system", "message-screen.css"],
    ]) {
      expect(read("src", ...file)).not.toMatch(/zoom:\s*var\(--fit\)/);
    }
  });

  it("lays the thumb clip, play lab and message column out 1/--fit as large", () => {
    expect(read("src", "components", "work", "hover-thumb.css")).toMatch(
      /\.wd-work-thumb-clip\s*\{[^}]*width:\s*calc\(100% \/ var\(--fit\)\)[^}]*height:\s*calc\(100% \/ var\(--fit\)\)/,
    );
    expect(read("src", "components", "play", "play-lab.css")).toMatch(
      /width:\s*min\(1740px, calc\(100% \/ var\(--fit\)\)\)/,
    );
    expect(read("src", "components", "system", "message-screen.css")).toMatch(
      /width:\s*min\(1200px, calc\(100% \/ var\(--fit\)\)\)/,
    );
  });

  it("fits the drawer layer, which holds the scrolling reader, by zoom and never a scale transform (pf-3x9.123)", () => {
    const globals = read("src", "app", "globals.css");
    const css = read("src", "components", "work", "drawer-shell.css");
    const scaleRule = globals.match(
      /@media \(min-width: 768px\) \{\s*\.wd-work-thumb-clip[^{]*\{([^}]*)\}/,
    );
    const zoomRule = globals.match(
      /\.wd-expand-layer\s*\{\s*zoom:\s*var\(--fit\);\s*\}/,
    );

    expect(zoomRule).not.toBeNull();
    expect(scaleRule?.[0]).not.toContain(".wd-expand-layer");
    // Under zoom the layer is plain inset 0, not 1/--fit as large.
    expect(css).not.toMatch(/calc\(100% \/ var\(--fit\)\)/);
    expect(css).not.toMatch(/scale:\s*var\(--fit\)/);
  });
});
