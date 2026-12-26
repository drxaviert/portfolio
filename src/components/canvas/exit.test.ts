import { describe, expect, it } from "vitest";
import {
  EXIT,
  EXIT_MS,
  cellJitter,
  cubicBezier,
  easeFade,
  escapeDecision,
  exitEndMs,
  exitOpacity,
  exitTileDelay,
} from "./exit";
import { INTRO } from "./intro";

/** A 6 x 5 visible grid, as a typical viewport shows. */
const GRID = Array.from({ length: 30 }, (_, i) => ({
  col: (i % 6) - 2,
  row: Math.floor(i / 6) + 3,
  yFrac: (Math.floor(i / 6) + 0.5) / 5,
}));

describe("exit curve", () => {
  it("fades on the /work filter's exit curve", () => {
    expect(easeFade(0)).toBe(0);
    expect(easeFade(1)).toBe(1);
    expect(easeFade(0.5)).toBeCloseTo(cubicBezier(0.4, 0, 1, 1, 0.5), 10);
    expect(easeFade(0.5)).toBeLessThan(0.4);
    expect(cubicBezier(0, 0, 1, 1, 0.37)).toBeCloseTo(0.37, 4);
    // CSS `ease` at 0.5 is ~0.8024.
    expect(cubicBezier(0.25, 0.1, 0.25, 1, 0.5)).toBeCloseTo(0.8024, 3);
  });
});

describe("the tuned choreography, on our clock", () => {
  // The beats as tuned, on their own 430ms timeline (pf-9cv.26, pf-3x9.164).
  const TUNED_MS = 430;
  const TUNED = {
    chromeDurationMs: 120,
    tileDelayMs: 60,
    spreadMs: 170,
    fadeMs: 200,
  } as const;

  it("keeps every beat at its place in the whole, to the ms", () => {
    for (const [name, at] of Object.entries(TUNED)) {
      const ours = EXIT[name as keyof typeof TUNED];
      expect(
        Math.abs(ours - (at / TUNED_MS) * EXIT_MS),
        name,
      ).toBeLessThanOrEqual(0.5);
    }
  });
});

describe("one tile: fade in place", () => {
  it("holds, then fades 1 -> 0", () => {
    expect(exitOpacity(0, 0, 1, false)).toBe(1);
    expect(exitOpacity(EXIT.fadeMs / 2, 0, 1, false)).toBeGreaterThan(0.6);
    expect(exitOpacity(EXIT.fadeMs, 0, 1, false)).toBe(0);
  });

  it("waits for its own start time", () => {
    expect(exitOpacity(150, 160, 1, false)).toBe(1);
    expect(exitOpacity(160 + EXIT.fadeMs, 160, 1, false)).toBe(0);
  });

  it("only ever goes down", () => {
    let opacity = 1;

    for (let t = 0; t <= EXIT.fadeMs; t += 5) {
      const a = exitOpacity(t, 0, 1, false);

      expect(a).toBeLessThanOrEqual(opacity);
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
    // Even with centres 0.1-0.9 of the screen, the starts spread widely.
    expect(Math.max(...delays) - Math.min(...delays)).toBeGreaterThan(
      EXIT.spreadMs / 2,
    );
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
    expect(Math.max(...top) - Math.min(...top)).toBeGreaterThan(
      EXIT.spreadMs / 7,
    );
  });

  it("finishes EXIT_MS after the chrome starts, quicker than the intro", () => {
    const worst = exitEndMs(EXIT.tileDelayMs + EXIT.spreadMs, false);

    expect(exitEndMs(Math.max(...delays), false)).toBeLessThanOrEqual(worst);
    // Three rounded beats, so the sum can sit 1ms off the dial.
    expect(Math.abs(worst - EXIT_MS)).toBeLessThanOrEqual(1);
    // The chrome is gone before the last tiles are.
    expect(EXIT.chromeDurationMs).toBeLessThan(worst / 2);
    expect(worst).toBeLessThan(INTRO.endMs);
    expect(worst).toBeLessThan(EXIT.capMs);
  });
});

describe("exit interruption and reduced motion", () => {
  it("fades from a mid-intro opacity without a jump", () => {
    expect(exitOpacity(0, 0, 0.35, false)).toBe(0.35);
    expect(exitOpacity(EXIT.fadeMs, 0, 0.35, false)).toBe(0);
  });

  it("is opacity-only under reduced motion, in 160-200ms", () => {
    expect(EXIT.reducedFadeMs).toBeGreaterThanOrEqual(160);
    expect(EXIT.reducedFadeMs).toBeLessThanOrEqual(200);
    expect(exitEndMs(370, true)).toBe(EXIT.reducedFadeMs);
    // Every tile fades together, ignoring its stagger delay.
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
