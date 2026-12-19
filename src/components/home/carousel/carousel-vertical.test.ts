import { describe, expect, it } from "vitest";
import { MOBILE_STACK } from "@/lib/home-frames";
import {
  AXIS,
  GAP,
  advance,
  crossesRight,
  edgeRightKeys,
  bezierSpec,
  easeSpec,
  exitLeft,
  keyStep,
  offRight,
  planIsClean,
  planStep,
  restEntities,
  retarget,
  sampleEntities,
  slotCount,
  slotOf,
  slotOrder,
  stepDuration,
  visibleItems,
} from "./carousel-math";
import type { Entity, Geometry } from "./carousel-math";

/**
 * The vertical stack runs the same engine on the other axis (x from the stack's
 * bottom, w the card's height; 3 slots). These mirror the horizontal tests, so
 * the one engine is held to the same invariants on both orientations.
 */
function stack(length = 560): Geometry {
  const { cols } = MOBILE_STACK;
  const u =
    (length - GAP * (cols.length - 1)) /
    cols.reduce((a: number, b) => a + b, 0);
  const slots: Geometry["slots"] = [];
  let x = 0;
  for (const c of cols) {
    slots.push({ x, w: c * u });
    x += c * u + GAP;
  }
  return { slots, rowWidth: length, gap: GAP };
}

const G = stack();
const inRow = (g: Geometry, e: Entity) =>
  e.from.x + e.from.w > 0 && e.from.x < g.rowWidth;

/** The worst deviation of a gap between drawn neighbours from the 12px gutter. */
function gapDeviation(g: Geometry, drawn: Entity[]): number {
  const row = drawn
    .filter((e) => inRow(g, e))
    .sort((a, b) => a.from.x - b.from.x);
  let worst = 0;
  for (let i = 1; i < row.length; i++) {
    const gap = row[i].from.x - (row[i - 1].from.x + row[i - 1].from.w);
    worst = Math.max(worst, Math.abs(gap - GAP));
  }
  return worst;
}

describe("vertical axis table", () => {
  it("is three slots on the height, four on the width", () => {
    expect(AXIS.vertical).toEqual({
      slots: 3,
      size: "height",
      edgeSlot: 2,
      drag: true,
    });
    expect(AXIS.horizontal).toEqual({
      slots: 4,
      size: "width",
      edgeSlot: 2,
      drag: false,
    });
  });

  it("scales the 753:180:83 columns to the stack with 12px gaps", () => {
    expect(G.slots).toHaveLength(3);
    expect(G.slots[0].x).toBe(0);
    for (let i = 1; i < 3; i++) {
      expect(G.slots[i].x - (G.slots[i - 1].x + G.slots[i - 1].w)).toBeCloseTo(
        GAP,
        6,
      );
    }
    const last = G.slots[2];
    expect(last.x + last.w).toBeCloseTo(G.rowWidth, 6);
    expect(G.slots[0].w / G.slots[1].w).toBeCloseTo(753 / 180, 6);
    expect(G.slots[1].w / G.slots[2].w).toBeCloseTo(180 / 83, 6);
  });

  it("fits a 390x844 phone's stack in one screen", () => {
    const { reserve, minH, maxH } = MOBILE_STACK;
    const length = Math.min(maxH, Math.max(minH, 844 - reserve));
    expect(length + reserve).toBeLessThanOrEqual(844);
  });

  it("answers Up and Down on the stack only", () => {
    expect(keyStep("ArrowUp", "vertical")).toBe(1);
    expect(keyStep("ArrowDown", "vertical")).toBe(-1);
    expect(keyStep("ArrowRight", "vertical")).toBe(1);
    expect(keyStep("ArrowLeft", "vertical")).toBe(-1);
    expect(keyStep("ArrowUp")).toBe(0);
    expect(keyStep("ArrowDown", "horizontal")).toBe(0);
    expect(keyStep("ArrowRight")).toBe(1);
  });
});

describe("vertical rest layout", () => {
  it("shows three of five, the rest waiting past the top in ring order", () => {
    expect(visibleItems(5, 0, 3)).toEqual([0, 1, 2]);
    expect(visibleItems(5, 3, 3)).toEqual([3, 4, 0]);
    expect(slotOrder(5, 2)).toEqual([2, 3, 4, 0, 1]);

    const rest = restEntities(G, 5, 0);
    expect(rest[0].from).toEqual(G.slots[0]);
    expect(rest[2].from).toEqual(G.slots[2]);
    // Waiting cards sit past the stack's far end, one gap beyond it.
    expect(rest[3].from.x).toBe(G.rowWidth + GAP);
    expect(rest[4].from.x).toBe(G.rowWidth + GAP);
  });

  it("lays out one slot per item for a short list, never more than three", () => {
    expect(slotCount(1, 3)).toBe(1);
    expect(slotCount(2, 3)).toBe(2);
    expect(slotCount(3, 3)).toBe(3);
    expect(slotCount(9, 3)).toBe(3);
    expect(slotCount(9)).toBe(4);
  });

  it("wraps a list of exactly three through a seam copy, none waiting off the stack", () => {
    const rest = restEntities(G, 3, 0);
    expect(rest.every((e) => e.from.x < G.rowWidth)).toBe(true);

    const planned = retarget(G, 3, 0, 1, rest);
    const main = planned.find((e) => e.item === 0 && !e.ghost)!;
    const ghost = planned.find((e) => e.item === 0 && e.ghost)!;
    // The card leaving slot 0 slides out below the bottom edge at its own length.
    expect(main.to).toEqual({ x: -(G.slots[0].w + GAP), w: G.slots[0].w });
    expect(ghost.from).toEqual(offRight(G));
    expect(ghost.to).toEqual(G.slots[2]);
    expect(planned.find((e) => e.item === 1)!.to).toEqual(G.slots[0]);
    expect(planned.find((e) => e.item === 2)!.to).toEqual(G.slots[1]);
  });

  it("centres a short list: the guide only has its own slots", () => {
    expect(slotCount(2, AXIS.vertical.slots)).toBe(2);
    const planned = retarget(G, 2, 0, 1, restEntities(G, 2, 0));
    // Two items swap through the first two slots; the third slot is never used.
    for (const e of planned) {
      expect(e.to.x).toBeLessThanOrEqual(G.slots[1].x);
    }
  });
});

describe("vertical steps", () => {
  it("moves every card one slot toward the main card, the main one out the bottom", () => {
    const planned = retarget(G, 6, 0, 1, restEntities(G, 6, 0));
    const main = planned.find((e) => e.item === 0 && !e.ghost)!;
    const second = planned.find((e) => e.item === 1)!;
    expect(second.to).toEqual(G.slots[0]);
    // Slot 0 leaves below the bottom edge, at its own length.
    expect(main.to.x + main.to.w).toBeLessThanOrEqual(-GAP + 0.001);
    expect(main.to.w).toBe(main.from.w);
    // A step from rest runs the same time as a horizontal one-slot step.
    expect(stepDuration(900, 1)).toBe(900);
  });

  it("wraps through a seam copy entering at the far end", () => {
    // Two items past the visible slots, so a forward step has a copy to bring.
    const planned = retarget(G, 5, 0, 3, restEntities(G, 5, 0));
    const ghosts = planned.filter((e) => e.ghost);
    expect(ghosts.length).toBeGreaterThan(0);
    for (const g of ghosts) expect(g.from.x).toBeGreaterThanOrEqual(G.rowWidth);
  });

  it("wraps the other way on a backward step", () => {
    const planned = retarget(G, 3, 0, -1, restEntities(G, 3, 0));
    const ghost = planned.find((e) => e.ghost)!;

    expect(ghost.item).toBe(2);
    expect(ghost.from).toEqual(exitLeft(G));
    expect(ghost.to).toEqual(G.slots[0]);
    expect(planned.find((e) => e.item === 2 && !e.ghost)!.to).toEqual(
      offRight(G),
    );
  });

  it("holds the 12px gutter between every adjacent pair on every frame of every step", () => {
    const linear = (t: number) => t;

    for (const n of [4, 5, 7, 12]) {
      for (const k of [1, 2, -1, -2]) {
        const planned = retarget(G, n, 0, k, restEntities(G, n, 0));
        for (let step = 0; step <= 200; step++) {
          const drawn = sampleEntities(planned, step * 5, 1000, linear)
            .filter(
              (e) => e.from.x + e.from.w > -GAP && e.from.x < G.rowWidth + GAP,
            )
            .sort((a, b) => a.from.x - b.from.x);
          for (let i = 1; i < drawn.length; i++) {
            const gap =
              drawn[i].from.x - (drawn[i - 1].from.x + drawn[i - 1].from.w);
            expect(gap, `n ${n} k ${k} step ${step}`).toBeGreaterThanOrEqual(
              GAP - 1e-6,
            );
          }
        }
      }
    }
  });

  it("lands every item on its slot after two quick steps", () => {
    const first = retarget(G, 3, 0, 1, restEntities(G, 3, 0));
    const midway = sampleEntities(
      first,
      100,
      1000,
      easeSpec("smooth", [0.5, 0, 0.1, 1]).fn,
    );
    const second: Entity[] = retarget(G, 3, 1, 1, midway);
    const offset = advance(advance(0, 1, 3), 1, 3);

    for (let item = 0; item < 3; item++) {
      const slot = slotOf(item, offset, 3);
      const ends = second.filter((e) => e.item === item).map((e) => e.to);
      expect(ends).toContainEqual(G.slots[slot]);
    }
  });

  it("never plans a stack from a burst of mixed presses", () => {
    let offset = 0;
    let run = restEntities(G, 9, 0);
    for (const k of [1, 1, -1, 2, -1, 1, 1, -2]) {
      const drawn = sampleEntities(run, 40, 100, (p) => p);
      const { planned } = planStep(
        G,
        9,
        offset,
        k,
        drawn,
        restEntities(G, 9, offset),
      );
      expect(planIsClean(G, planned)).toBe(true);
      offset = advance(offset, k, 9);
      run = planned;
    }
  });
});

describe("the stack's top edge is the row's right edge", () => {
  it("a forward step brings a card in through the top: it crosses, and its strength ramps 1 to 0", () => {
    const { planned } = planStep(
      G,
      9,
      0,
      1,
      restEntities(G, 9, 0),
      restEntities(G, 9, 1),
    );
    const crossing = planned.filter(
      (e) => !e.ghost && crossesRight(e, G.rowWidth),
    );
    expect(crossing.length).toBeGreaterThan(0);
    const arriving = crossing.find((e) => e.from.x >= G.rowWidth)!;
    expect(arriving).toBeDefined();
    const fade = 23;
    const keys = edgeRightKeys(
      arriving.from.x + arriving.from.w,
      arriving.to.x + arriving.to.w,
      G.rowWidth,
      fade,
    );
    expect(keys[0].value).toBe(1);
    expect(keys.at(-1)!.value).toBe(0);
    // Monotone down: the edge melts away as the card lands.
    for (let i = 1; i < keys.length; i++)
      expect(keys[i].value).toBeLessThanOrEqual(keys[i - 1].value);
  });

  it("a card resting in the top slot does not cross, so nothing shows at rest", () => {
    for (const e of restEntities(G, 9, 0).filter((x) => x.from.x < G.rowWidth))
      expect(crossesRight(e, G.rowWidth)).toBe(false);
  });
});

describe("a held key on the stack", () => {
  const HELD_MS = 360;
  const HELD_PROGRESS = 0.6;
  const LINEAR = bezierSpec([0, 0, 1, 1]);

  function hold(n: number, k: number, seconds: number) {
    let offset = 0;
    let run: { entities: Entity[]; t0: number } | null = null;
    let steps = 0;
    let minVisible = Infinity;
    let worstGap = 0;

    for (let now = 0; now < seconds * 1000; now += 33) {
      if (run && now - run.t0 >= HELD_MS) run = null;
      const drawn = run
        ? sampleEntities(run.entities, now - run.t0, HELD_MS, LINEAR.fn)
        : restEntities(G, n, offset);
      if (steps >= 1) {
        minVisible = Math.min(
          minVisible,
          drawn.filter((e) => inRow(G, e)).length,
        );
        worstGap = Math.max(worstGap, gapDeviation(G, drawn));
      }
      if (run && (now - run.t0) / HELD_MS < HELD_PROGRESS) continue;
      const plan = retarget(G, n, offset, k, drawn);
      if (run && !planIsClean(G, plan)) continue;
      offset = advance(offset, k, n);
      run = { entities: plan, t0: now };
      steps += 1;
    }
    return { steps, minVisible, worstGap };
  }

  for (const k of [1, -1]) {
    it(`never empties the stack and keeps every gap 12px held ${k > 0 ? "forward" : "back"}`, () => {
      for (const n of [5, 12]) {
        const result = hold(n, k, 30);
        expect(result.steps).toBeGreaterThan(50);
        expect(result.minVisible).toBeGreaterThanOrEqual(3);
        expect(result.worstGap).toBeLessThan(0.5);
      }
    });
  }
});
