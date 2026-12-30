import {
  AURORA_BLEND,
  AURORA_SCALE,
  SKY_SCENE_HEIGHT,
  skyMaskAt,
} from "./cosmic-sky";
import type { AuroraRaster } from "./aurora-raster";

/**
 * The aurora's light on the sky (pf-5lp.81). The curtain's own pixels are
 * averaged into a coarse grid, spread wide and let fall below the lower edge,
 * and the result is painted under the curtain and upscaled by the browser. It
 * is made from the frame it lights, so it moves, brightens and changes colour
 * with the curtain and cannot outlive it. DOM-free, so it can be unit tested.
 */

/** Raster columns and rows in one cell; the spread is several cells, so the grid never shows. */
export const GLOW_CELL = 12;
/** Scene px per cell. */
export const GLOW_CELL_PX = GLOW_CELL * AURORA_SCALE;
/** A few raster pixels per cell are plenty for an average: every second column, every fourth row. */
const STRIDE_X = 2;
const STRIDE_Y = 4;

export type AuroraGlow = {
  readonly cols: number;
  readonly rows: number;
  /** Scene px from the left edge of the raster to the left edge of the grid; 0 or less. */
  readonly offset: number;
  /** RGBA bytes, row by row, ready for an ImageData. */
  readonly pixels: Uint8ClampedArray<ArrayBuffer>;
  update(raster: AuroraRaster): void;
};

/** Half a normalised bell curve in cells: `kernel[d]` is the weight `d` cells away. */
function bell(spread: number): Float32Array {
  const sigma = spread / GLOW_CELL_PX;
  const kernel = new Float32Array(Math.ceil(sigma * 2.5) + 1);
  let sum = 0;

  for (let d = 0; d < kernel.length; d += 1) {
    kernel[d] = Math.exp(-(d * d) / (2 * sigma * sigma));
    sum += d === 0 ? kernel[d] : kernel[d] * 2;
  }

  return kernel.map((weight) => weight / sum);
}

/**
 * `first` is the raster's first column on the scene grid. Cells sit on that grid
 * too, so sliding the scene under a resize only translates the light.
 */
export function createAuroraGlow(
  first: number,
  rasterCols: number,
): AuroraGlow {
  const { light } = AURORA_BLEND;
  const lead = ((first % GLOW_CELL) + GLOW_CELL) % GLOW_CELL;
  const cols = Math.ceil((lead + rasterCols) / GLOW_CELL);
  const rows = Math.ceil(light.height / GLOW_CELL_PX);
  const pixels = new Uint8ClampedArray(cols * rows * 4);
  // Premultiplied colour and coverage per cell, and the same half spread.
  const cells = new Float32Array(cols * rows * 4);
  const half = new Float32Array(cols * rows * 4);
  const across = bell(light.spreadX);
  const down = bell(light.spreadY);
  const samples = (GLOW_CELL / STRIDE_X) * (GLOW_CELL / STRIDE_Y);
  const drop = light.drop / GLOW_CELL_PX;
  const stride = cols * 4;
  const line = new Float32Array(stride);
  /** Rows the curtain itself can reach; below them there is only its light. */
  const lit = Math.min(
    rows,
    Math.ceil(SKY_SCENE_HEIGHT / AURORA_SCALE / GLOW_CELL),
  );
  // How much of row `from` reaches row `y`, `drop` lower. Read between two
  // cells, so `drop` is not rounded to the grid.
  const fall = Float32Array.from({ length: rows * lit }, (_, i) => {
    const away = Math.abs(Math.floor(i / lit) - drop - (i % lit));
    const near = Math.floor(away);

    return (
      (down[near] ?? 0) * (1 - (away - near)) +
      (down[near + 1] ?? 0) * (away - near)
    );
  });
  // The light eases to nothing by its last row, so it ends without a line.
  const ease = Array.from({ length: rows }, (_, y) => {
    const x = Math.min(1, ((rows - 1 - y) / (rows - 1)) * 3);

    return x * x * (3 - 2 * x);
  });

  return {
    cols,
    rows,
    offset: 0 - lead * AURORA_SCALE,
    pixels,
    update(raster) {
      cells.fill(0);

      for (let y = STRIDE_Y >> 1; y < raster.rows; y += STRIDE_Y) {
        // What the sky's own mask hides casts no light.
        const shown =
          skyMaskAt((y * AURORA_SCALE) / SKY_SCENE_HEIGHT) / (255 * samples);
        const row = ((y / GLOW_CELL) | 0) * cols;

        for (let x = STRIDE_X >> 1; x < raster.cols; x += STRIDE_X) {
          const from = (y * raster.cols + x) * 4;
          const alpha = raster.pixels[from + 3];

          if (alpha === 0) continue;

          const a = alpha * shown;
          const to = (row + (((x + lead) / GLOW_CELL) | 0)) * 4;

          cells[to] += raster.pixels[from] * a;
          cells[to + 1] += raster.pixels[from + 1] * a;
          cells[to + 2] += raster.pixels[from + 2] * a;
          cells[to + 3] += a;
        }
      }

      // Sideways; past the rims the last cell repeats.
      for (let y = 0; y < lit; y += 1) {
        const row = y * stride;

        for (let x = 0; x < stride; x += 1) {
          half[row + x] = cells[row + x] * across[0];
        }

        for (let d = 1; d < across.length; d += 1) {
          const weight = across[d];

          for (let x = 0; x < cols; x += 1) {
            const to = row + x * 4;
            const a = row + (x > d ? x - d : 0) * 4;
            const b = row + (x + d < cols ? x + d : cols - 1) * 4;

            half[to] += (cells[a] + cells[b]) * weight;
            half[to + 1] += (cells[a + 1] + cells[b + 1]) * weight;
            half[to + 2] += (cells[a + 2] + cells[b + 2]) * weight;
            half[to + 3] += (cells[a + 3] + cells[b + 3]) * weight;
          }
        }
      }

      // Downward, a whole row at a time; outside the grid there is no light.
      for (let y = 0; y < rows; y += 1) {
        line.fill(0);

        for (let from = 0; from < lit; from += 1) {
          const weight = fall[y * lit + from];

          if (weight === 0) continue;

          const row = from * stride;

          for (let x = 0; x < stride; x += 1) line[x] += half[row + x] * weight;
        }

        const row = y * stride;
        const strength = light.strength * ease[y] * 255;

        for (let x = 0; x < stride; x += 4) {
          const coverage = line[x + 3];
          const scale = coverage > 1e-5 ? 1 / coverage : 0;

          pixels[row + x] = line[x] * scale;
          pixels[row + x + 1] = line[x + 1] * scale;
          pixels[row + x + 2] = line[x + 2] * scale;
          pixels[row + x + 3] = coverage * strength;
        }
      }
    },
  };
}
