import { describe, expect, it } from "vitest";
import {
  EXIT,
  cubicBezier,
  easeOutRow,
  escapeDecision,
  exitDropPx,
  exitEndMs,
  exitOpacity,
  exitStep,
  exitTileStart,
  pxToWorld,
  rankRows,
} from "./exit";
import { INTRO } from "./intro";
import {
  FILTER_OUT_MS,
  FILTER_OUT_STEP_MS,
  FILTER_STAGGER_CAP,
} from "@/components/work/work-filter";

describe("exit matches the index filter-out", () => {
  it("uses the rows' duration, stagger and cap", () => {
    expect(EXIT.tileDurationMs).toBe(FILTER_OUT_MS);
    expect(EXIT.stepMs).toBe(FILTER_OUT_STEP_MS);
    expect(EXIT.stepCap).toBe(FILTER_STAGGER_CAP);
    expect(EXIT.dropPx).toBe(10);
  });

  it("eases on cubic-bezier(0.4, 0, 1, 1)", () => {
    expect(easeOutRow(0)).toBe(0);
    expect(easeOutRow(1)).toBe(1);
    // Accelerating: well behind linear at the midpoint.
    expect(easeOutRow(0.5)).toBeLessThan(0.4);
    // Linear bezier is the identity.
    expect(cubicBezier(0, 0, 1, 1, 0.37)).toBeCloseTo(0.37, 4);
    // CSS `ease` at 0.5 is ~0.8024.
    expect(cubicBezier(0.25, 0.1, 0.25, 1, 0.5)).toBeCloseTo(0.8024, 3);
  });

  it("drops 10px down over one tile run and holds the fade for 30%", () => {
    const start = exitTileStart(0);
    const holdEnd = start + EXIT.tileDurationMs * EXIT.fadeHold;

    expect(exitDropPx(start, 0, false)).toBe(0);
    expect(exitDropPx(start + EXIT.tileDurationMs, 0, false)).toBe(10);
    expect(exitOpacity(holdEnd - 1, 0, 1, false)).toBe(1);
    expect(exitOpacity(holdEnd + 60, 0, 1, false)).toBeLessThan(1);
    expect(exitOpacity(start + EXIT.tileDurationMs, 0, 1, false)).toBe(0);
  });

  it("moves monotonically: down and out", () => {
    let drop = 0;
    let opacity = 1;

    for (let t = 0; t <= exitEndMs(0, false); t += 10) {
      const d = exitDropPx(t, 0, false);
      const a = exitOpacity(t, 0, 1, false);

      expect(d).toBeGreaterThanOrEqual(drop);
      expect(a).toBeLessThanOrEqual(opacity);
      drop = d;
      opacity = a;
    }
  });
});

describe("exit stagger and length", () => {
  it("staggers rows top-down by 24ms, capped at 10 steps", () => {
    expect(exitTileStart(1) - exitTileStart(0)).toBe(24);
    expect(exitStep(14)).toBe(10);
    expect(exitTileStart(14)).toBe(exitTileStart(10));
  });

  it("lets the chrome lead the first row", () => {
    expect(exitTileStart(0)).toBeGreaterThan(0);
    expect(exitTileStart(0)).toBeLessThan(EXIT.chromeDurationMs);
  });

  it("stays short and quicker than the intro", () => {
    // A typical viewport shows 4-6 rows: 556-604ms.
    expect(exitEndMs(4, false)).toBe(556);
    expect(exitEndMs(5, false)).toBe(580);
    // Even the capped worst case is under 700ms.
    expect(exitEndMs(99, false)).toBe(700);
    expect(exitEndMs(99, false)).toBeLessThan(INTRO.endMs);
  });

  it("ranks the visible rows by screen y, top first", () => {
    const ranks = rankRows([
      { key: 7, y: 420 },
      { key: 3, y: -40 },
      { key: 5, y: 180 },
      { key: 7, y: 421 },
    ]);

    expect(ranks.get(3)).toBe(0);
    expect(ranks.get(5)).toBe(1);
    expect(ranks.get(7)).toBe(2);
  });

  it("converts the px drop to world units at the held camera", () => {
    expect(pxToWorld(10, 500, 500)).toBe(10);
    // Camera further back mid-intro: the same 10px needs more world distance.
    expect(pxToWorld(10, 700, 500)).toBe(14);
    expect(pxToWorld(10, 475, 500)).toBe(9.5);
  });
});

describe("exit interruption and reduced motion", () => {
  it("fades from a mid-intro opacity without a jump", () => {
    expect(exitOpacity(0, 0, 0.35, false)).toBe(0.35);
    expect(exitOpacity(exitEndMs(0, false), 0, 0.35, false)).toBe(0);
  });

  it("is opacity-only under reduced motion, in 160-200ms", () => {
    expect(EXIT.reducedFadeMs).toBeGreaterThanOrEqual(160);
    expect(EXIT.reducedFadeMs).toBeLessThanOrEqual(200);
    expect(exitEndMs(6, true)).toBe(EXIT.reducedFadeMs);
    expect(exitDropPx(120, 0, true)).toBe(0);
    expect(exitOpacity(90, 4, 1, true)).toBeCloseTo(0.5, 5);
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
