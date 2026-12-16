import { describe, expect, it } from "vitest";
import {
  GAP,
  advance,
  bezierSpec,
  planIsClean,
  restEntities,
  retarget,
  sampleEntities,
} from "./carousel-math";
import type { Entity, Geometry } from "./carousel-math";

/**
 * A held arrow (pf-3x9.64): the key repeats every 33 ms, a repeat is taken once
 * the run in flight is 60% along (HELD_PROGRESS) and the plan is clean, and each
 * run is 360 ms linear (HELD_MS). The run never lands, so every plan starts
 * from the cards as drawn. Run for a minute in either direction: the row must
 * never go empty.
 */
const G: Geometry = {
  slots: [
    { x: 0, w: 753 },
    { x: 765, w: 180 },
    { x: 957, w: 83 },
    { x: 1052, w: 84 },
  ],
  rowWidth: 1136,
  gap: GAP,
};
const HELD_MS = 360;
const HELD_PROGRESS = 0.6;
const LINEAR = bezierSpec([0, 0, 1, 1]);

function hold(n: number, k: number, seconds: number) {
  let offset = 0;
  let run: {
    entities: Entity[];
    t0: number;
  } | null = null;
  let steps = 0;
  let minVisible = Infinity;
  let firstEmpty: number | null = null;
  let maxEntities = 0;
  let worstGap = 0;

  for (let now = 0; now < seconds * 1000; now += 33) {
    // The clock finishing lands the run (settle): the next repeat plans from rest.
    if (run && now - run.t0 >= HELD_MS) run = null;
    const drawn = run
      ? sampleEntities(run.entities, now - run.t0, HELD_MS, LINEAR.fn)
      : restEntities(G, n, offset);

    // How much of the row's width is covered by drawn cards.
    if (steps >= 1) {
      const covered = drawn
        .filter((e) => e.from.x + e.from.w > 0 && e.from.x < G.rowWidth)
        .reduce(
          (sum, e) =>
            sum +
            Math.min(e.from.x + e.from.w, G.rowWidth) -
            Math.max(e.from.x, 0),
          0,
        );
      const visible = drawn.filter(
        (e) => e.from.x + e.from.w > 0 && e.from.x < G.rowWidth,
      ).length;
      minVisible = Math.min(minVisible, visible);
      if (covered < G.rowWidth * 0.5 && firstEmpty === null) firstEmpty = steps;
    }
    maxEntities = Math.max(maxEntities, drawn.length);

    // The gap between neighbouring drawn cards stays one gap wide (pf-3x9.132:
    // cards leaving through the right end used to take equal travel, so a card
    // still narrowing pulled away from the one behind it).
    const inRow = drawn
      .filter((e) => e.from.x + e.from.w > 0 && e.from.x < G.rowWidth)
      .sort((a, b) => a.from.x - b.from.x);
    for (let i = 1; i < inRow.length; i++) {
      const gap = inRow[i].from.x - (inRow[i - 1].from.x + inRow[i - 1].from.w);
      worstGap = Math.max(worstGap, Math.abs(gap - GAP));
    }

    if (run && (now - run.t0) / HELD_MS < HELD_PROGRESS) continue;
    const plan = retarget(G, n, offset, k, drawn);
    if (run && !planIsClean(G, plan)) continue;

    offset = advance(offset, k, n);
    run = { entities: plan, t0: now };
    steps += 1;
  }

  return { steps, minVisible, firstEmpty, maxEntities, worstGap };
}

describe("a held arrow key", () => {
  for (const k of [1, -1]) {
    it(`never empties the row held ${k > 0 ? "forward" : "back"} for 60 s`, () => {
      const result = hold(18, k, 60);
      expect(result.steps).toBeGreaterThan(100);
      expect(result.firstEmpty).toBeNull();
      expect(result.minVisible).toBeGreaterThanOrEqual(4);
      expect(result.maxEntities).toBeLessThan(40);
    });

    it(`keeps every gap at ${GAP}px held ${k > 0 ? "forward" : "back"}`, () => {
      for (const n of [8, 18]) {
        expect(hold(n, k, 30).worstGap).toBeLessThan(0.5);
      }
    });
  }
});
