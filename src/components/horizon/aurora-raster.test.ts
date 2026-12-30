import { describe, expect, it } from "vitest";
import {
  RAY_EDGE_AT,
  RAY_ROWS,
  createAuroraRaster,
  rayOpacity,
  type AuroraRay,
} from "./aurora-raster";

/** A ray of one flat colour and alpha. */
const flat = (r: number, g: number, b: number, a: number): AuroraRay => {
  const ray = new Float32Array(RAY_ROWS * 4);

  for (let i = 0; i < RAY_ROWS; i += 1) ray.set([r, g, b, a], i * 4);

  return ray;
};
const pixel = (
  raster: ReturnType<typeof createAuroraRaster>,
  x: number,
  y: number,
) =>
  Array.from(
    raster.pixels.slice(
      (y * raster.cols + x) * 4,
      (y * raster.cols + x) * 4 + 4,
    ),
  );

describe("aurora raster", () => {
  it("stacks rays the way layers of a sheet do, keeping their colour", () => {
    const raster = createAuroraRaster(3, 100);
    const ray = flat(200, 100, 50, 1);

    raster.add(1, ray, 0, 100, 0.5, 2);
    raster.resolve();
    expect(pixel(raster, 1, 40)).toEqual([
      200,
      100,
      50,
      Math.round(rayOpacity(0.5) * 255),
    ]);

    // Two halves are the same picture as one whole ray.
    raster.clear();
    raster.add(1, ray, 0, 100, 0.2, 2);
    raster.add(1, ray, 0, 100, 0.3, 2);
    raster.resolve();
    expect(pixel(raster, 1, 40)[3]).toBe(Math.round(rayOpacity(0.5) * 255));

    raster.add(1, ray, 0, 100, 40, 2);
    raster.resolve();
    expect(pixel(raster, 1, 40)[3]).toBeGreaterThan(250);
    expect(pixel(raster, 0, 40)).toEqual([0, 0, 0, 0]);
    expect(pixel(raster, 2, 40)).toEqual([0, 0, 0, 0]);
  });

  it("fades the lower edge over the asked rows, centred at one place", () => {
    const profile = (edge: number) => {
      const raster = createAuroraRaster(1, 120);

      raster.add(0, flat(255, 255, 255, 1), 10, 100, 0.5, edge);
      raster.resolve();

      const full = rayOpacity(0.5) * 255;

      // As a share of the ray's own strength.
      return Array.from(
        { length: 120 },
        (_, y) => pixel(raster, 0, y)[3] / full,
      );
    };
    const partial = (values: number[]) =>
      values.filter((v, y) => y > 50 && v > 0.02 && v < 0.98).length;
    const middle = (values: number[]) =>
      values.slice(20).reduce((sum, v) => sum + v, 20);

    expect(partial(profile(2))).toBeLessThanOrEqual(3);
    expect(partial(profile(8))).toBeGreaterThanOrEqual(6);
    expect(middle(profile(2))).toBeCloseTo(10 + 100 * RAY_EDGE_AT, 0);
    expect(middle(profile(8))).toBeCloseTo(middle(profile(2)), 0);
  });

  it("moves with the ray by fractions of a row, so the edge never steps", () => {
    const light = (top: number) => {
      const raster = createAuroraRaster(1, 120);

      raster.add(0, flat(255, 255, 255, 1), top, 80, 1, 2);
      raster.resolve();

      let sum = 0;

      for (let y = 40; y < 120; y += 1) sum += pixel(raster, 0, y)[3] / 255;

      return sum;
    };

    for (let i = 0; i < 20; i += 1) {
      expect(light(10 + (i + 1) / 20) - light(10 + i / 20)).toBeCloseTo(
        1 / 20,
        1,
      );
    }
  });

  it("ignores rays outside the buffer and starts clean after clear", () => {
    const raster = createAuroraRaster(2, 20);
    const ray = flat(9, 9, 9, 1);

    raster.add(-1, ray, 0, 20, 1, 1);
    raster.add(2, ray, 0, 20, 1, 1);
    raster.add(0, ray, -90, 40, 1, 1);
    raster.add(0, ray, 50, 40, 1, 1);
    raster.resolve();
    expect(raster.pixels.every((v) => v === 0)).toBe(true);

    raster.add(0, ray, -10, 40, 1, 1);
    raster.resolve();
    expect(pixel(raster, 0, 5)[3]).toBeGreaterThan(100);
    raster.clear();
    raster.resolve();
    expect(raster.pixels.every((v) => v === 0)).toBe(true);
  });
});
