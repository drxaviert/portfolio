import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const globals = read("src/app/globals.css");

/** The declaration block of the file's forced-colors media query. */
function forcedColorsBlock(css: string): string {
  return (
    css.match(/@media \(forced-colors: active\) \{([\s\S]*?)\r?\n\}/)?.[1] ?? ""
  );
}

describe("global interaction rules", () => {
  it("paints the phase surface on the body above injected framework rules", () => {
    // Next's built-in error and not-found paths stream an unlayered
    // body{color:#000;background:#fff} into the page, which outranks the
    // layered base rule. This scoped, unlayered rule keeps the phase tokens in
    // charge on every route.
    expect(globals).toMatch(
      /html\[data-phase\] body \{\s*background-color: var\(--surface\);\s*color: var\(--on-surface\);/,
    );
  });

  it("drops the double-tap-zoom wait on every control", () => {
    // iOS Safari holds the first tap ~300ms without this. :where() keeps the
    // rule at zero specificity, so no component loses its own touch behaviour.
    expect(globals).toMatch(
      /:where\(a, button, input, select, textarea, label, \[role="button"\]\) \{\s*touch-action: manipulation;/,
    );
  });

  it("gives shadow-only surfaces an edge in forced colours", () => {
    // Windows High Contrast drops box-shadow. Cards and menus are shadow-only
    // by rule (no stroke), so each owner restores a CanvasText edge inside an
    // @media (forced-colors: active) block: no effect in normal rendering.
    const shadowCard = forcedColorsBlock(globals);
    expect(shadowCard).toContain(".shadow-card");
    expect(shadowCard).toMatch(/border: 1px solid CanvasText/);

    const ring = forcedColorsBlock(read("src/components/home/ring-hover.css"));
    expect(ring).toContain(".ring-host");
    expect(ring).toMatch(/border: 1px solid CanvasText/);

    const reader = forcedColorsBlock(read("src/components/work/reader.css"));
    for (const selector of [
      ".wd-reader-panel",
      ".wd-reader-action",
      ".wd-step-tab",
      ".wd-step-replay",
    ]) {
      expect(reader).toContain(selector);
    }
    expect(reader).toMatch(/border: 1px solid CanvasText/);

    const ruler = forcedColorsBlock(
      read("src/components/work/scroll-ruler.css"),
    );
    expect(ruler).toContain(".wd-ruler-card-inner");
    expect(ruler).toMatch(/border: 1px solid CanvasText/);
  });

  it("derives the 768-1279 dock slot from the 964px home frame", () => {
    // 852 = 48 inset + 220 top band + 12 + 560 card band + 12; 370 = 852 - 964 / 2
    // is the slot's offset below the viewport centre (50dvh) at fit 1.
    const slot = 48 + 220 + 12 + 560 + 12;
    const frameHeight = 964;
    const offset = slot - frameHeight / 2;
    expect(slot).toBe(852);
    expect(offset).toBe(370);
    const dock = read("src/components/nav/nav-dock.css");
    expect(dock).toContain(
      `top: max(${slot}px, calc(50dvh / var(--home-fit) + ${offset}px));`,
    );
    expect(globals).toContain(`height: ${frameHeight}px;`);
  });
});
