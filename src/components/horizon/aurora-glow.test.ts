import { describe, expect, it } from "vitest";
import { GLOW_CELL, GLOW_CELL_PX, createAuroraGlow } from "./aurora-glow";
import { RAY_ROWS, createAuroraRaster } from "./aurora-raster";
import { AURORA_BLEND, AURORA_SCALE, SKY_SCENE_HEIGHT } from "./cosmic-sky";

const ROWS = SKY_SCENE_HEIGHT / AURORA_SCALE;
const ray = new Float32Array(RAY_ROWS * 4);

for (let i = 0; i < RAY_ROWS; i += 1) ray.set([200, 100, 50, 1], i * 4);

/** A curtain of `light` over raster columns [from, to), its lower edge near row 90. */
const curtain = (cols: number, from: number, to: number, light = 1) => {
  const raster = createAuroraRaster(cols, ROWS);

  for (let x = from; x < to; x += 1) raster.add(x, ray, 0, 94, light, 4);
  raster.resolve();
  return raster;
};
const alphaAt = (
  glow: ReturnType<typeof createAuroraGlow>,
  x: number,
  y: number,
) => glow.pixels[(y * glow.cols + x) * 4 + 3];

describe("aurora light on the sky", () => {
  it("falls below the curtain in the curtain's colour and ends without a line", () => {
    const glow = createAuroraGlow(0, 160);

    glow.update(curtain(160, 0, 160));

    const middle = glow.cols >> 1;
    const below = Math.ceil(300 / GLOW_CELL_PX);
    const at = (below * glow.cols + middle) * 4;

    expect(glow.pixels[at + 3]).toBeGreaterThan(20);
    expect(Math.abs(glow.pixels[at] - 200)).toBeLessThanOrEqual(1);
    expect(Math.abs(glow.pixels[at + 1] - 100)).toBeLessThanOrEqual(1);

    for (let y = below; y + 1 < glow.rows; y += 1) {
      expect(alphaAt(glow, middle, y + 1)).toBeLessThanOrEqual(
        alphaAt(glow, middle, y),
      );
    }

    expect(alphaAt(glow, middle, glow.rows - 1)).toBe(0);
    expect(glow.rows * GLOW_CELL_PX).toBe(AURORA_BLEND.light.height);
  });

  it("is brightest under the curtain, grows with it, and goes when it goes", () => {
    const glow = createAuroraGlow(0, 320);
    const row = Math.round(216 / GLOW_CELL_PX);
    const under = Math.floor(30 / GLOW_CELL);
    const far = Math.floor(300 / GLOW_CELL);

    glow.update(curtain(320, 0, 80, 0.4));

    const faint = alphaAt(glow, under, row);

    expect(faint).toBeGreaterThan(0);
    expect(alphaAt(glow, far, row)).toBe(0);
    glow.update(curtain(320, 0, 80, 1.2));
    expect(alphaAt(glow, under, row)).toBeGreaterThan(faint);
    glow.update(createAuroraRaster(320, ROWS));
    expect(glow.pixels.some((v) => v !== 0)).toBe(false);
  });

  it("stays on the scene grid, so a resize only slides it", () => {
    // The same 80 scene columns lit, seen by two windows that start elsewhere.
    const first = [-200, -187];
    const [a, b] = first.map((start) => {
      const glow = createAuroraGlow(start, 420);

      glow.update(curtain(420, -40 - start, 40 - start));
      expect(glow.offset).toBeLessThanOrEqual(0);
      expect(glow.offset).toBeGreaterThan(-GLOW_CELL_PX);
      return { glow, cell: Math.floor(start / GLOW_CELL) };
    });

    for (let cell = -12; cell < 12; cell += 1) {
      for (let y = 0; y < a.glow.rows; y += 1) {
        expect(alphaAt(a.glow, cell - a.cell, y)).toBe(
          alphaAt(b.glow, cell - b.cell, y),
        );
      }
    }
  });
});
