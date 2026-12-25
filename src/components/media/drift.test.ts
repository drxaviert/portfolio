import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEPTH,
  measureDrift,
  restAt,
  solveDrift,
  writeDrift,
  type DriftBox,
  type DriftPose,
} from "./drift";

const css = readFileSync(
  join(process.cwd(), "src", "components", "media", "drift.css"),
  "utf8",
).replace(/\s+/g, " ");

const VIEW = 878;
const at = (pose: DriftPose, scroll: number) =>
  pose.speed * (pose.rest - scroll);

/** A study at 1440: header, a wide figure, two 2-up rows, the project nav. */
const study: DriftBox[] = [
  { top: 411, height: 576, left: 0, width: 1024, speed: DEPTH.mid },
  { top: 1011, height: 281, left: 0, width: 500, speed: DEPTH.far },
  { top: 1011, height: 281, left: 524, width: 500, speed: DEPTH.near },
  { top: 1317, height: 281, left: 0, width: 500, speed: DEPTH.far },
  { top: 1317, height: 281, left: 524, width: 500, speed: DEPTH.near },
  { top: 208, height: 147, left: 0, width: 1024, speed: 0 },
  { top: 1654, height: 70, left: 0, width: 1024, speed: 0 },
];

/** The same pieces in a phone's one column, 24px apart, taking turns. */
const phone = (count: number): DriftBox[] => [
  { top: 100, height: 100, left: 0, width: 380, speed: 0 },
  ...Array.from({ length: count }, (_, i) => ({
    top: 232 + i * 238,
    height: 214,
    left: 0,
    width: 380,
    speed: i % 2 ? DEPTH.far : DEPTH.near,
  })),
  { top: 232 + count * 238 + 8, height: 73, left: 0, width: 380, speed: 0 },
];

/** The tightest gap between any two boxes in a column that show together. */
function tightest(boxes: DriftBox[], view: number, max: number) {
  const poses = solveDrift(boxes, view, max);
  let least = Infinity;

  for (let scroll = 0; scroll <= max; scroll += 4) {
    const drawn = boxes.map((box, i) => box.top + at(poses[i], scroll));
    boxes.forEach((upper, a) =>
      boxes.forEach((lower, b) => {
        const shared =
          Math.min(upper.left + upper.width, lower.left + lower.width) -
          Math.max(upper.left, lower.left);
        if (shared <= 1 || lower.top < upper.top + upper.height) return;
        if (drawn[a] + upper.height < scroll || drawn[b] > scroll + view)
          return;
        least = Math.min(least, drawn[b] - drawn[a] - upper.height);
      }),
    );
  }

  return { least, poses };
}

describe("restAt", () => {
  const box = (top: number) => ({ top, height: 200 });

  it("rests what shows first at the top, and what shows last at the end", () => {
    expect(restAt(box(100), 900, 3000)).toBe(0);
    expect(restAt(box(3500), 900, 3000)).toBe(3000);
  });

  it("spreads the ones between in page order", () => {
    const rests = [900, 1500, 2100, 2700].map((top) =>
      restAt(box(top), 900, 3000),
    );

    expect(rests).toEqual([...rests].sort((a, b) => a! - b!));
    expect(rests[0]).toBeGreaterThan(0);
    expect(rests[3]).toBeLessThan(3000);
  });

  it("has no answer for a block that shows at both limits", () => {
    expect(restAt({ top: 208, height: 750 }, 878, 155)).toBeNull();
  });
});

describe("solveDrift", () => {
  it("keeps a desktop study's depths, and every gap", () => {
    const { least, poses } = tightest(study, VIEW, 921);

    expect(poses.slice(0, 5).map(({ speed }) => speed)).toEqual([
      DEPTH.mid,
      DEPTH.far,
      DEPTH.near,
      DEPTH.far,
      DEPTH.near,
    ]);
    expect(least).toBeGreaterThanOrEqual(8);
  });

  it.each([3, 5, 12, 26])(
    "slows a phone's column of %i until no gap closes",
    (count) => {
      const boxes = phone(count);
      const max = boxes.at(-1)!.top + 73 + 90 - 915;
      const { least, poses } = tightest(boxes, 915, max);

      expect(least).toBeGreaterThanOrEqual(8 - 0.1);
      expect(Math.max(...poses.map(({ speed }) => speed))).toBeLessThanOrEqual(
        DEPTH.near,
      );
    },
  );

  it("shows nothing displaced at either scroll limit", () => {
    const max = 921;
    const poses = solveDrift(study, VIEW, max);

    study.forEach((box, i) => {
      const part = 0.15 * box.height;
      if (box.top + part <= VIEW) expect(at(poses[i], 0)).toBeCloseTo(0);
      if (box.top + box.height - part >= max) {
        expect(at(poses[i], max)).toBeCloseTo(0);
      }
    });
  });

  it("holds a page that does not scroll", () => {
    expect(solveDrift(study, 2000, 0).every(({ speed }) => speed === 0)).toBe(
      true,
    );
  });
});

describe("on the page", () => {
  it("writes numbers to the figure and marks its children, only if it moves", () => {
    document.body.innerHTML =
      '<figure id="a"><div></div><figcaption></figcaption></figure><figure id="b"><div data-drift></div></figure>';
    const [a, b] = document.querySelectorAll<HTMLElement>("figure");

    writeDrift([
      { figure: a, pose: { rest: 120, speed: 0.12 }, reach: 1500 },
      { figure: b, pose: { rest: 0, speed: 0 }, reach: 1500 },
    ]);

    expect(a.style.getPropertyValue("--drift-rest")).toBe("120.0px");
    expect(a.style.getPropertyValue("--drift-speed")).toBe("0.1200");
    expect(a.querySelectorAll(":scope > [data-drift]")).toHaveLength(2);
    expect(b.querySelector("[data-drift]")).toBeNull();
  });

  it("has nothing to plan on a page without figures", () => {
    expect(measureDrift(document.createElement("div"))).toEqual([]);
  });
});

describe("the drift stylesheet", () => {
  it("moves only behind both gates, transform only, off the scroll", () => {
    expect(css).toMatch(
      /@supports \(animation-timeline: scroll\(\)\)[^{]*\{ @media \(prefers-reduced-motion: no-preference\) \{ \[data-drift\]/,
    );
    expect(css).toContain("animation-timeline: scroll(nearest block);");
    expect(css.match(/@keyframes block-drift \{.*?\} \}/)![0]).not.toMatch(
      /top:|margin|height:/,
    );
  });
});
