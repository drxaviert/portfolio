import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The inner pages' nav bar and content column come from ONE source
 * (pf-3x9.121): --wd-gutter -> --wd-nav-w -> --wd-grid-w (globals.css). jsdom
 * has no layout, so the first block pins that the CSS keeps that chain, and the
 * second evaluates the same chain numerically (constants read from the CSS, so
 * a changed value changes the test) at every width from 768 to 2560.
 */
const read = (...p: string[]) =>
  readFileSync(join(process.cwd(), "src", ...p), "utf8");
const globals = read("app", "globals.css");
const dockCss = read("components", "nav", "nav-dock.css");
const indexCss = read("components", "work", "work-index.css");

/** The rail's own numbers, outside the drawer's zoom like the rest here. */
const NOTE_GAP = 64;
const LABEL = 44;

function px(token: string): number {
  const m = globals.match(new RegExp(`${token}:\\s*(\\d+(?:\\.\\d+)?)px;`));
  if (!m) throw new Error(`missing ${token}`);
  return Number(m[1]);
}
const NAV_MAX = px("--wd-nav-max");
const OUTSET = px("--wd-nav-outset");
const RAIL = Number(
  read("components", "work", "drawer-grid.css").match(
    /--wd-rail-room:\s*(\d+)px/,
  )?.[1],
);
const GUTTER_VW = Number(
  globals.match(
    /--wd-gutter:\s*calc\((\d+(?:\.\d+)?)vw \/ var\(--fit\)\)/,
  )?.[1],
);
const FIT_MIN = Number(globals.match(/--fit-min:\s*([\d.]+);/)?.[1]);

function model(w: number, h = 900, scrollbar = 0) {
  const fit = Math.max(FIT_MIN, Math.min(1, w / 1440, h / 910));
  const layer = w / fit;
  const gutter = (GUTTER_VW * w) / 100 / fit;
  const nav = Math.min(NAV_MAX, layer - 2 * gutter);
  const cqi = layer - 32 - (2 * scrollbar) / fit; // panel inset 16 each side
  const rail = w >= 1024 ? RAIL : 0;
  const grid = Math.min(cqi - 96 - 2 * rail, nav - 2 * OUTSET - 32);
  const content = grid + 32; // the rows' box: list, breadcrumb, filter row
  // "↑ Top" (reader.css, .wd-rail): from the content's edge to the panel's.
  const air = w >= 1024 ? 0 : px("--wd-rail-air");
  const edge = (cqi - grid) / 2;
  const gap = (from: number) => Math.min(NOTE_GAP, from - LABEL - air);
  const top = { reader: gap(edge), index: gap(edge - 16), edge };
  return { fit, nav, content, top, left: ((layer - nav) / 2) * fit, w };
}

describe("inner-page nav and content column share one gutter", () => {
  it("keeps the chain gutter -> nav width -> grid width in the CSS", () => {
    expect(globals).toMatch(
      /--wd-nav-w:\s*min\(\s*var\(--wd-nav-max\),\s*calc\(100vw \/ var\(--fit\) - 2 \* var\(--wd-gutter\)\)/,
    );
    expect(globals).toMatch(
      /--wd-grid-w:\s*min\([^;]*var\(--wd-nav-w\) - 2 \* var\(--wd-nav-outset\) - 32px/,
    );
    expect(dockCss).toMatch(
      /width:\s*var\(--wd-nav-w\);\s*left:\s*calc\(50% - var\(--wd-nav-w\) \/ 2\)/,
    );
    expect(indexCss).toMatch(/max-width:\s*calc\(var\(--wd-grid-w\) \+ 96px\)/);
  });

  it("is at least as wide as the content column from 768 to 2560", () => {
    for (let w = 768; w <= 2560; w += 4) {
      for (const scrollbar of [0, 15]) {
        const m = model(w, 900, scrollbar);
        expect(m.nav, `w=${w} sb=${scrollbar}`).toBeGreaterThanOrEqual(
          m.content + 2 * OUTSET - 1e-6,
        );
      }
    }
  });

  it("leaves the Top rail a gap and the panel's edge clear from 768 to 2560", () => {
    expect(px("--reader-note-gap")).toBe(NOTE_GAP);
    for (let w = 768; w <= 2560; w += 1) {
      const { reader, index, edge } = model(w).top;
      // The rows stop 16px past the grid, so their text is 16px further off.
      expect(reader, `w=${w}`).toBeGreaterThanOrEqual(20);
      expect(index + 16, `w=${w}`).toBeGreaterThanOrEqual(20);
      expect(reader + LABEL, `w=${w}`).toBeLessThanOrEqual(edge);
      expect(index + 16 + LABEL, `w=${w}`).toBeLessThanOrEqual(edge + 1e-6);
      // From the laptop tier it is the full note gap, as it was.
      if (w >= 1024) expect(Math.min(reader, index)).toBeCloseTo(NOTE_GAP, 5);
    }
  });

  it("keeps a proportional gap to the window edge from 768 to 2560", () => {
    for (let w = 768; w <= 2560; w += 4) {
      for (const h of [600, 900, 1300]) {
        const m = model(w, h);
        // 5% of the window, never the old ~14px.
        expect(m.left, `w=${w} h=${h}`).toBeGreaterThanOrEqual(
          (GUTTER_VW / 100) * w - 1e-6,
        );
        expect(m.left).toBeGreaterThan(30);
      }
    }
  });
});
