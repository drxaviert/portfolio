import { describe, expect, it } from "vitest";
import { BOIL_VARIANTS } from "./annotation-timeline";
import { strokesFor } from "./annotation-strokes";
import {
  ARROW_GAP,
  arrowTip,
  CIRCLE_REACH,
  FAMILY_FACES,
  labelAnchor,
} from "./family-faces";

describe("letter boil", () => {
  it.each(FAMILY_FACES)(
    "every letter of $label changes on every variant swap",
    (face) => {
      const set = strokesFor(face);
      const letters = Array.from(face.label).length;

      for (let i = 0; i < letters; i++) {
        for (let v = 0; v < BOIL_VARIANTS; v++) {
          const next = (v + 1) % BOIL_VARIANTS;

          expect(
            Math.abs(set.rotate[next][i] - set.rotate[v][i]),
          ).toBeGreaterThan(1);
          expect(Math.abs(set.lift[next][i] - set.lift[v][i])).toBeGreaterThan(
            1,
          );
        }
      }
    },
  );

  it("letter 0 of the first label moves across variants", () => {
    const { rotate } = strokesFor(FAMILY_FACES[0]);

    expect(new Set(rotate.map((r) => r[0])).size).toBe(BOIL_VARIANTS);
  });
});

describe("arrow gap", () => {
  it.each(FAMILY_FACES)(
    "$id: tip is ARROW_GAP outside the circle, label ARROW_GAP above the tail",
    (face) => {
      const tip = arrowTip(face);
      const { cx, cy, rx, ry } = face.face;
      const dx = tip.x - cx;
      const dy = tip.y - cy;
      // Ellipse-normalised distance of the tip, scaled back to image px.
      const along = Math.hypot(dx, dy);
      const edge = 1 / Math.hypot(dx / along / rx, dy / along / ry);

      expect(along - edge * CIRCLE_REACH).toBeCloseTo(ARROW_GAP, 5);
      expect(face.arrow.from.y - labelAnchor(face).y).toBe(ARROW_GAP);
    },
  );
});
