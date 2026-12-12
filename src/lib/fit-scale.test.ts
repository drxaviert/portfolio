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
  it("scales the drawer layer and the reader dock with one rule, not zoom", () => {
    const globals = read("src", "app", "globals.css");
    const rule = globals.match(
      /@media \(min-width: 768px\) \{\s*\.wd-expand-layer,\s*\.wd-nav-dock\[data-nav-state="reader"\]\s*\{([^}]*)\}/,
    );

    expect(rule?.[1]).toMatch(/scale:\s*var\(--fit\);/);
    expect(rule?.[1]).toMatch(
      /transform-origin:\s*var\(--fit-origin,\s*0 0\);/,
    );
  });

  it("lays the layer out 1/--fit as large so it fills the viewport once scaled", () => {
    const css = read("src", "components", "work", "drawer-shell.css");

    expect(css).not.toMatch(/zoom:\s*var\(--fit\)/);
    expect(css).toMatch(/width:\s*calc\(100% \/ var\(--fit\)\)/);
    expect(css).toMatch(/height:\s*calc\(100% \/ var\(--fit\)\)/);
  });
});
