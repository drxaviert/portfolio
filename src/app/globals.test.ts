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
});

describe("text on the accent", () => {
  /** WCAG relative luminance of a `#rrggbb` colour. */
  function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5]
      .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));

    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  it("reads at 4.5:1 or better in every phase (pf-h2p.35)", () => {
    const hex = (name: string) =>
      globals.match(new RegExp(`${name}: (#[0-9a-f]{6});`))?.[1] ?? "";
    // Every block that sets the pair: the :root fallback and each phase rule.
    const pairs = [
      ...globals.matchAll(
        /--primary: var\((--palette-[\w-]+)\);[\s\S]*?--on-primary: var\((--palette-[\w-]+)\);/g,
      ),
    ];

    expect(pairs.length).toBeGreaterThanOrEqual(4);
    for (const [, fill, ink] of pairs) {
      const [light, dark] = [luminance(hex(fill)), luminance(hex(ink))].sort(
        (a, b) => b - a,
      );
      expect((light + 0.05) / (dark + 0.05), fill).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("phase palettes", () => {
  // A second copy of a block silently wins the cascade, so edits to the first
  // do nothing (pf-h2p.54).
  const bare = globals.replace(/\/\*[\s\S]*?\*\//g, "");

  it.each(["day", "dawn", "dusk", "night"])(
    "declares the %s palette in exactly one block",
    (phase) => {
      // Rules that belong to this phase alone (`:root` doubles as Day's
      // fallback; rules shared between phases are excluded).
      const blocks = [...bare.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
        .filter(
          ([, selector]) =>
            selector.replace(/:root\s*,/, "").trim() ===
            `[data-phase="${phase}"]`,
        )
        .map((match) => match[2]);
      const palettes = blocks.filter((body) => /--surface:/.test(body));
      expect(palettes).toHaveLength(1);

      const names = blocks.flatMap((body) =>
        [...body.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]),
      );
      expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
    },
  );
});

describe("12px label floor on fit surfaces (pf-h2p.72)", () => {
  const css = globals.replace(/\r\n/g, "\n");
  /** The rule that redeclares the small type tokens from one fit variable. */
  const rule = (fit: string) =>
    css.match(
      new RegExp(
        `\\n  ([^{}]*?) \\{\\n    --text-xs: calc\\(0\\.75rem / var\\(${fit}\\)\\);\\n    --text-xs-plus: max\\(0\\.8125rem, calc\\(0\\.75rem / var\\(${fit}\\)\\)\\);`,
      ),
    )?.[1] ?? "";

  it("divides the home surfaces by --home-fit", () => {
    expect(rule("--home-fit")).toContain("[data-home-frame]");
    expect(rule("--home-fit")).toContain('[data-nav-state="home"]');
  });

  it("divides every --fit surface by --fit", () => {
    for (const surface of [
      ".wd-expand-layer",
      ".wd-work-thumb-clip",
      ".wd-message-column",
      '.wd-nav-dock[data-nav-state="reader"]',
    ]) {
      expect(rule("--fit"), surface).toContain(surface);
    }
  });

  it("leaves the root tokens plain", () => {
    expect(css).toContain("--text-xs: 0.75rem;");
    expect(css).toContain("--text-xs-plus: 0.8125rem;");
  });
});
