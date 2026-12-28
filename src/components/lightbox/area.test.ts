import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIT } from "@/components/canvas/transition";
import { fitArea, measureArea } from "./area";

/**
 * Every lightbox fits its picture to one room, between the nav and its own
 * controls (area.css; docs/design-system/lightbox-switch.md).
 */

const root = join(process.cwd(), "src");
const read = (...path: string[]) =>
  readFileSync(join(root, ...path), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

const PICTURES = {
  portrait: { width: 1080, height: 1920 },
  square: { width: 1000, height: 1000 },
  wide: { width: 1920, height: 1080 },
  veryWide: { width: 2390, height: 1000 },
};

/** The rooms measured in the browser, from a laptop to a phone on its side. */
const AREAS = [
  { width: 1177, height: 440 },
  { width: 1242, height: 667 },
  { width: 380, height: 675 },
  { width: 780, height: 241 },
  { width: 651.1, height: 795.8 },
];

describe("fitArea", () => {
  it.each(Object.entries(PICTURES))("fits a %s picture whole", (_, picture) => {
    for (const area of AREAS) {
      const { width, height } = fitArea(picture, area);
      // Inside, to the half px of the rounding, and as large as it goes.
      expect(width).toBeLessThanOrEqual(area.width + 0.5);
      expect(height).toBeLessThanOrEqual(area.height + 0.5);
      expect(
        Math.min(area.width - width, area.height - height),
      ).toBeLessThanOrEqual(0.5);
      // Its own proportions, to the same half px a side.
      const ratio = picture.width / picture.height;
      expect(Math.abs(width - height * ratio)).toBeLessThanOrEqual(
        0.5 + 0.5 * ratio,
      );
    }
  });

  it("grows and shrinks with the room", () => {
    const at = (share: number) =>
      fitArea(PICTURES.wide, { width: 1200 * share, height: 600 * share });
    expect(at(0.5).width / at(1).width).toBeCloseTo(0.5, 2);
    expect(at(2).width / at(1).width).toBeCloseTo(2, 2);
  });

  it("never comes to nothing", () => {
    expect(fitArea(PICTURES.veryWide, { width: 1, height: 0.1 })).toEqual({
      width: 1,
      height: 1,
    });
  });
});

describe("measureArea", () => {
  it("is null for a room that is not laid out", () => {
    expect(measureArea(null)).toBeNull();
    expect(measureArea(document.createElement("div"))).toBeNull();
  });

  it("is the element's rect on screen", () => {
    const element = document.createElement("div");
    element.getBoundingClientRect = () => new DOMRect(94.5, 106.8, 1177, 440);
    expect(measureArea(element)).toEqual({
      left: 94.5,
      top: 106.8,
      width: 1177,
      height: 440,
    });
  });
});

describe("the room", () => {
  const globals = read("app", "globals.css");
  const area = read("components", "lightbox", "area.css");

  it("starts at the nav's edges, on the tokens the nav itself stands on", () => {
    expect(area).toContain("var(--nav-edge-top) / var(--lightbox-px, 1)");
    expect(area).toContain("var(--nav-edge-bottom) / var(--lightbox-px, 1)");

    const dock = read("components", "nav", "nav-dock.css");
    // At the top: the panel's inset, the nav's own inset and its height, scaled.
    expect(dock).toContain(
      "top: calc(var(--fit) * (var(--wd-panel-inset) + var(--wd-nav-inset)));",
    );
    expect(dock).toContain("height: var(--wd-nav-height);");
    expect(globals).toContain(
      "--nav-top-clear: calc(var(--wd-nav-inset) + var(--wd-nav-height));",
    );
    expect(globals).toContain(
      "--nav-edge-top: calc( var(--fit) * (var(--wd-panel-inset) + var(--nav-top-clear)) );",
    );
    // At the foot: a phone's dock.
    expect(dock).toContain(
      "bottom: calc(var(--nav-dock-bottom) / var(--home-fit));",
    );
    expect(globals).toContain(
      "--nav-edge-bottom: calc( var(--nav-dock-bottom) + var(--wd-nav-height) * var(--home-fit) );",
    );
  });

  it("keeps the page gutter the swipe strip counts with", () => {
    expect(globals).toContain(`--page-gutter: max(${FIT.phoneGutter}px,`);
    expect(area).toContain("var(--lightbox-beside, var(--page-gutter))");
  });

  it("is the only thing that sizes a picture in a lightbox", () => {
    const sheets = [
      ["work", "media-zoom.css", ".wd-lightbox-frame"],
      ["canvas", "focus-viewer.css", ".cv-viewer__frame"],
      ["design-system", "lightbox-demo.css", ".ds-lightbox-frame"],
    ];
    for (const [folder, file, frame] of sheets) {
      const css = read("components", folder, file);
      const rule = css.slice(css.indexOf(`${frame} {`)).split("}")[0];
      expect(rule).not.toMatch(/\b(width|height|max-width|max-height):/);
    }

    // Nobody lays the room out anew.
    const others = (readdirSync(root, { recursive: true }) as string[])
      .map((path) => path.replace(/\\/g, "/"))
      .filter((path) => path.endsWith(".css") && !path.endsWith("/area.css"))
      .filter((path) => /\.lightbox-(area|fit)\b/.test(read(path)));
    expect(others).toEqual([]);
  });
});
