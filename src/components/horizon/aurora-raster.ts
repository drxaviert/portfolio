/**
 * The aurora's pixel buffer (pf-5lp.77). A folded curtain needs several rays per
 * raster column, and one `drawImage` per ray was most of the sky's frame cost.
 * Rays are summed here in plain arrays instead and reach the canvas as a single
 * upload per frame. Light adds up, so a ray split in two looks the same as one:
 * that is what keeps folds from popping as they cross the raster. One soft
 * shoulder per pixel then turns the sum into opacity, so nothing clips. DOM-free, so it can be unit tested.
 */

/** Rows in a cached ray; more than the raster has, so a moving ray never steps. */
export const RAY_ROWS = 512;

/** The most of a ray its lower edge may take up; the edge is centred half of this above the ray's end. */
export const RAY_EDGE_MAX = 0.09;
export const RAY_EDGE_AT = 1 - RAY_EDGE_MAX / 2;

/** One ray, top to bottom, `RAY_ROWS` x (r, g, b as 0..255, alpha as 0..1), without its lower edge. */
export type AuroraRay = Float32Array;

export type AuroraRaster = {
  readonly cols: number;
  readonly rows: number;
  /** RGBA bytes, row by row, ready for an ImageData. Filled by `resolve`. */
  readonly pixels: Uint8ClampedArray<ArrayBuffer>;
  clear(): void;
  /**
   * Add one ray's light to a column: `top` and `length` in rows (fractions are
   * fine), `edge` the rows its lower edge fades over.
   */
  add(
    column: number,
    ray: AuroraRay,
    top: number,
    length: number,
    light: number,
    edge: number,
  ): void;
  /** Write what was added since `clear` into `pixels`. */
  resolve(): void;
};

/** Opacity of a pixel holding this much light: equal when faint, easing to 1 (close to 1 - exp(-light), and cheaper). */
export function rayOpacity(light: number): number {
  return 1 - 1 / (1 + light + (light * light) / 2);
}

export function createAuroraRaster(cols: number, rows: number): AuroraRaster {
  // Colour times light, column by column, because rays are vertical.
  const summed = new Float32Array(cols * rows * 4);
  const pixels = new Uint8ClampedArray(cols * rows * 4);
  /** The rows each column touched; the rest are skipped. */
  const from = new Int32Array(cols).fill(rows);
  const to = new Int32Array(cols);

  return {
    cols,
    rows,
    pixels,
    clear() {
      // Only what the last frame touched.
      for (let x = 0; x < cols; x += 1) {
        if (from[x] < to[x]) {
          summed.fill(0, (x * rows + from[x]) * 4, (x * rows + to[x]) * 4);
        }
      }

      pixels.fill(0);
      from.fill(rows);
      to.fill(0);
    },
    add(column, ray, top, length, light, edge) {
      const centre = top + length * RAY_EDGE_AT;
      const half = Math.max(1e-3, Math.min(edge, length * RAY_EDGE_MAX) / 2);
      const start = Math.max(0, Math.ceil(top - 0.5));
      const end = Math.min(rows, Math.ceil(centre + half - 0.5));

      if (start >= end || column < 0 || column >= cols) return;

      const perRow = RAY_ROWS / length;
      const edgeTop = centre - half;
      let at = (column * rows + start) * 4;

      for (let y = start; y < end; y += 1, at += 4) {
        const r = ((y + 0.5 - top) * perRow) | 0;
        const i = (r < 0 ? 0 : r >= RAY_ROWS ? RAY_ROWS - 1 : r) * 4;
        let a = light * ray[i + 3];
        const e = (y + 0.5 - edgeTop) / (half * 2);

        if (e > 0) a *= 1 - e * e * (3 - 2 * e);

        summed[at] += ray[i] * a;
        summed[at + 1] += ray[i + 1] * a;
        summed[at + 2] += ray[i + 2] * a;
        summed[at + 3] += a;
      }

      if (start < from[column]) from[column] = start;
      if (end > to[column]) to[column] = end;
    },
    resolve() {
      for (let x = 0; x < cols; x += 1) {
        for (let y = from[x]; y < to[x]; y += 1) {
          const at = (x * rows + y) * 4;
          const a = summed[at + 3];

          if (a < 0.002) continue;

          const out = (y * cols + x) * 4;
          const scale = 1 / a;

          pixels[out] = summed[at] * scale;
          pixels[out + 1] = summed[at + 1] * scale;
          pixels[out + 2] = summed[at + 2] * scale;
          pixels[out + 3] = rayOpacity(a) * 255;
        }
      }
    },
  };
}
