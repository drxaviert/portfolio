import { describe, expect, it } from "vitest";
import {
  EXIT,
  TILE_MS,
  cellJitter,
  cubicBezier,
  easeDrop,
  easeFade,
  escapeDecision,
  exitDropPx,
  exitEndMs,
  exitOpacity,
  exitTileDelay,
  pxToWorld,
} from "./exit";
import { INTRO } from "./intro";

/** A 6 x 5 visible grid, as a typical viewport shows. */
const GRID = Array.from({ length: 30 }, (_, i) => ({
  col: (i % 6) - 2,
  row: Math.floor(i / 6) + 3,
  yFrac: (Math.floor(i / 6) + 0.5) / 5,
}));

describe("exit curves", () => {
  it("drops on an ease-out and fades on an ease-in", () => {
    expect(easeDrop(0)).toBe(0);
    expect(easeDrop(1)).toBe(1);
    expect(easeDrop(0.5)).toBeGreaterThan(0.8);
    expect(easeFade(0.5)).toBeLessThan(0.4);
    expect(cubicBezier(0, 0, 1, 1, 0.37)).toBeCloseTo(0.37, 4);
    // CSS `ease` at 0.5 is ~0.8024.
    expect(cubicBezier(0.25, 0.1, 0.25, 1, 0.5)).toBeCloseTo(0.8024, 3);
  });
});

describe("one tile: drop, then fade", () => {
  it("drops 50px, fully opaque through the first half", () => {
    expect(EXIT.dropPx).toBe(50);
    expect(exitDropPx(0, 0, false)).toBe(0);
    expect(exitDropPx(EXIT.dropMs, 0, false)).toBe(50);
    // Ease-out: most of the travel is done by the midpoint, still opaque.
    expect(exitDropPx(EXIT.fadeAtMs, 0, false)).toBeGreaterThan(40);
    expect(exitOpacity(EXIT.fadeAtMs, 0, 1, false)).toBe(1);
  });

  it("starts the fade at exactly half the drop and ends both together", () => {
    expect(EXIT.fadeAtMs).toBe(EXIT.dropMs / 2);
    expect(EXIT.fadeMs).toBe(EXIT.dropMs / 2);
    expect(EXIT.fadeAtMs + EXIT.fadeMs).toBe(EXIT.dropMs);
    expect(TILE_MS).toBe(EXIT.dropMs);
    // Just before the end both are still moving; at the end both are done.
    expect(exitDropPx(EXIT.dropMs - 10, 0, false)).toBeLessThan(50);
    expect(exitOpacity(EXIT.dropMs - 10, 0, 1, false)).toBeGreaterThan(0);
    expect(exitOpacity(EXIT.dropMs, 0, 1, false)).toBe(0);
  });

  it("converts the 50px drop to world units at the held camera", () => {
    expect(pxToWorld(EXIT.dropPx, 500, 500)).toBe(50);
    expect(pxToWorld(EXIT.dropPx, 700, 500)).toBe(70);
  });

  it("runs 400-450ms per tile", () => {
    expect(TILE_MS).toBeGreaterThanOrEqual(400);
    expect(TILE_MS).toBeLessThanOrEqual(450);
  });

  it("waits for its own start time", () => {
    expect(exitDropPx(150, 160, false)).toBe(0);
    expect(exitOpacity(150 + EXIT.fadeAtMs, 160, 1, false)).toBe(1);
  });

  it("moves monotonically: down, then out", () => {
    let drop = 0;
    let opacity = 1;

    for (let t = 0; t <= TILE_MS; t += 5) {
      const d = exitDropPx(t, 0, false);
      const a = exitOpacity(t, 0, 1, false);

      expect(d).toBeGreaterThanOrEqual(drop);
      expect(a).toBeLessThanOrEqual(opacity);
      drop = d;
      opacity = a;
    }
  });
});

describe("per-tile stagger", () => {
  const delays = GRID.map((tile) =>
    exitTileDelay(tile.yFrac, tile.col, tile.row),
  );

  it("gives every visible tile its own start", () => {
    expect(new Set(delays.map((d) => d.toFixed(3))).size).toBe(delays.length);
  });

  it("is deterministic for a layout", () => {
    expect(GRID.map((t) => exitTileDelay(t.yFrac, t.col, t.row))).toEqual(
      delays,
    );
    expect(cellJitter(3, -7)).toBe(cellJitter(3, -7));
    expect(cellJitter(3, -7)).not.toBe(cellJitter(-7, 3));
  });

  it("keeps the starts inside the spread, after the chrome begins", () => {
    for (const d of delays) {
      expect(d).toBeGreaterThanOrEqual(EXIT.tileDelayMs);
      expect(d).toBeLessThanOrEqual(EXIT.tileDelayMs + EXIT.spreadMs);
    }
    expect(EXIT.spreadMs).toBeGreaterThanOrEqual(250);
    expect(EXIT.spreadMs).toBeLessThanOrEqual(300);
    // Even with centres 0.1-0.9 of the screen, the starts spread widely.
    expect(Math.max(...delays) - Math.min(...delays)).toBeGreaterThan(150);
  });

  it("runs top-down on average", () => {
    const rowMean = (row: number) => {
      const own = GRID.flatMap((t, i) => (t.row === row ? [delays[i]] : []));
      return own.reduce((a, b) => a + b, 0) / own.length;
    };

    expect(rowMean(3)).toBeLessThan(rowMean(5));
    expect(rowMean(5)).toBeLessThan(rowMean(7));
  });

  it("does not fire a row as one line", () => {
    const top = GRID.flatMap((t, i) => (t.row === 3 ? [delays[i]] : []));
    expect(Math.max(...top) - Math.min(...top)).toBeGreaterThan(40);
  });

  it("finishes within 800ms of the chrome starting, quicker than the intro", () => {
    const worst = exitEndMs(EXIT.tileDelayMs + EXIT.spreadMs, false);

    expect(exitEndMs(Math.max(...delays), false)).toBeLessThanOrEqual(worst);
    expect(worst).toBeLessThanOrEqual(800);
    expect(worst).toBeGreaterThanOrEqual(700);
    expect(worst).toBeLessThan(INTRO.endMs);
  });

  it("converts the px drop to world units at the held camera", () => {
    expect(pxToWorld(10, 500, 500)).toBe(10);
    expect(pxToWorld(10, 700, 500)).toBe(14);
  });
});

describe("exit interruption and reduced motion", () => {
  it("fades from a mid-intro opacity without a jump", () => {
    expect(exitOpacity(0, 0, 0.35, false)).toBe(0.35);
    expect(exitOpacity(TILE_MS, 0, 0.35, false)).toBe(0);
  });

  it("is opacity-only under reduced motion, in 160-200ms", () => {
    expect(EXIT.reducedFadeMs).toBeGreaterThanOrEqual(160);
    expect(EXIT.reducedFadeMs).toBeLessThanOrEqual(200);
    expect(exitEndMs(370, true)).toBe(EXIT.reducedFadeMs);
    expect(exitDropPx(120, 0, true)).toBe(0);
    expect(exitOpacity(90, 300, 1, true)).toBeCloseTo(0.5, 5);
  });
});

describe("Esc on the canvas", () => {
  const idle = { viewerOpen: false, tileSelected: false, leaving: false };

  it("exits from the idle grid", () => {
    expect(escapeDecision(idle)).toBe("exit");
  });

  it("only clears a selected tile", () => {
    expect(escapeDecision({ ...idle, tileSelected: true })).toBe("pass");
  });

  it("leaves Esc to an open viewer", () => {
    expect(escapeDecision({ ...idle, viewerOpen: true })).toBe("pass");
    expect(
      escapeDecision({ ...idle, viewerOpen: true, tileSelected: true }),
    ).toBe("pass");
  });

  it("swallows repeat presses while the exit plays", () => {
    expect(escapeDecision({ ...idle, leaving: true })).toBe("swallow");
  });
});
