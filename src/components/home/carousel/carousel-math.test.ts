import { describe, expect, it } from "vitest";
import {
  GAP,
  VISIBLE_SLOTS,
  advance,
  clickAction,
  RETARGET_BEZIER,
  bezierSpec,
  crossesRight,
  easeSpec,
  edgeLeftKeys,
  entityKey,
  exitLeft,
  keyStep,
  linearEasing,
  parseBezier,
  offRight,
  restEntities,
  retarget,
  stepDuration,
  sampleEntities,
  slotCount,
  slotOf,
  slotOrder,
  stepMode,
  visibleItems,
} from "./carousel-math";
import type { Entity, Geometry } from "./carousel-math";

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
const SMOOTH = easeSpec("smooth", [0.5, 0, 0.1, 1]);
const EXPO = easeSpec("expo-out", [0.5, 0, 0.1, 1]);

describe("ring order", () => {
  it("wraps four items by modulo", () => {
    expect(slotOrder(4, 0)).toEqual([0, 1, 2, 3]);
    expect(slotOrder(4, 1)).toEqual([1, 2, 3, 0]);
    expect(slotOrder(4, advance(1, -2, 4))).toEqual([3, 0, 1, 2]);
    expect(advance(3, 1, 4)).toBe(0);
    expect(advance(0, -1, 4)).toBe(3);
    expect(advance(1, 3, 4)).toBe(0);
  });

  it("shows the first four of six and keeps the rest offscreen in order", () => {
    expect(visibleItems(6, 0)).toEqual([0, 1, 2, 3]);
    expect(visibleItems(6, 1)).toEqual([1, 2, 3, 4]);
    expect(visibleItems(6, 5)).toEqual([5, 0, 1, 2]);
    expect(slotOrder(6, 2)).toEqual([2, 3, 4, 5, 0, 1]);
    expect(slotOf(1, 2, 6)).toBe(5);
    expect(slotOf(5, 2, 6)).toBe(3);
  });

  it("steps +1, -1 and +k", () => {
    expect(visibleItems(6, advance(0, 1, 6))).toEqual([1, 2, 3, 4]);
    expect(visibleItems(6, advance(0, -1, 6))).toEqual([5, 0, 1, 2]);
    expect(visibleItems(6, advance(0, 3, 6))).toEqual([3, 4, 5, 0]);
  });

  it("lays out one column per item, never more than the four slots", () => {
    expect(slotCount(0)).toBe(0);
    expect(slotCount(1)).toBe(1);
    expect(slotCount(3)).toBe(3);
    expect(slotCount(4)).toBe(VISIBLE_SLOTS);
    expect(slotCount(30)).toBe(VISIBLE_SLOTS);
  });
});

describe("clicks and keys", () => {
  it("brings the clicked slot to the front by its slot index", () => {
    expect(clickAction(1, "work")).toEqual({ type: "step", by: 1 });
    expect(clickAction(3, "work")).toEqual({ type: "step", by: 3 });
    const after = advance(0, 3, 4);
    expect(slotOf(3, after, 4)).toBe(0);
  });

  it("opens a work in the first slot and ignores the placeholder", () => {
    expect(clickAction(0, "work")).toEqual({ type: "open" });
    expect(clickAction(0, "placeholder")).toEqual({ type: "none" });
    expect(clickAction(2, "placeholder")).toEqual({ type: "step", by: 2 });
  });

  it("maps the arrow keys to steps", () => {
    expect(keyStep("ArrowRight")).toBe(1);
    expect(keyStep("ArrowLeft")).toBe(-1);
    expect(keyStep("Enter")).toBe(0);
  });

  it("crossfades under reduced motion", () => {
    expect(stepMode(true)).toBe("crossfade");
    expect(stepMode(false)).toBe("tween");
  });
});

describe("easing", () => {
  it("defaults to smooth: a gentle start, not expo's snap", () => {
    expect(SMOOTH.css).toBe("cubic-bezier(0.5, 0, 0.1, 1)");
    // easeOutExpo is already ~40% of the way at 7% of the time; smooth is not.
    expect(EXPO.fn(0.07)).toBeGreaterThan(0.35);
    expect(SMOOTH.fn(0.07)).toBeLessThan(0.05);
    expect(SMOOTH.fn(0)).toBe(0);
    expect(SMOOTH.fn(1)).toBe(1);
    expect(SMOOTH.fn(0.7)).toBeGreaterThan(0.85);
  });

  it("offers the named presets as CSS beziers", () => {
    expect(easeSpec("glide", [0, 0, 1, 1]).css).toBe(
      "cubic-bezier(0.65, 0, 0.35, 1)",
    );
    expect(easeSpec("quint-out", [0, 0, 1, 1]).css).toBe(
      "cubic-bezier(0.22, 1, 0.36, 1)",
    );
    expect(easeSpec("sheet", [0, 0, 1, 1]).css).toBe(
      "cubic-bezier(0.32, 0.72, 0, 1)",
    );
  });

  it("keeps the exact expo curve, sampled for linear()", () => {
    expect(EXPO.fn(0.5)).toBeCloseTo(1 - 2 ** -5, 10);
    expect(EXPO.css.startsWith("linear(0 0%")).toBe(true);
    expect(EXPO.css.endsWith("1 100%)")).toBe(true);
    expect(linearEasing(EXPO.fn)).toBe(EXPO.css);
  });

  it("takes a free cubic-bezier", () => {
    expect(easeSpec("custom", [0.2, 0, 0.8, 1]).css).toBe(
      "cubic-bezier(0.2, 0, 0.8, 1)",
    );
    expect(parseBezier("0.5, 0, 0.1, 1")).toEqual([0.5, 0, 0.1, 1]);
    expect(parseBezier("cubic-bezier(0.3 0 0.7 1)")).toEqual([0.3, 0, 0.7, 1]);
    expect(parseBezier("1.5, 0, 0.1, 1")).toBeNull();
    expect(parseBezier("0.5, 0, 0.1")).toBeNull();
    expect(parseBezier("a, b, c, d")).toBeNull();
  });

  it("retargets on an ease-out that starts moving", () => {
    const retargeted = bezierSpec(RETARGET_BEZIER);
    expect(retargeted.fn(0.07)).toBeGreaterThan(SMOOTH.fn(0.07) * 5);
  });
});

describe("wrap seam", () => {
  it("pushes the card leaving slot 0 out left at its own width, and a copy in from the right", () => {
    const planned = retarget(G, 4, 0, 1, restEntities(G, 4, 0));
    const main = planned.find((e) => e.item === 0 && !e.ghost)!;
    const ghost = planned.find((e) => e.item === 0 && e.ghost)!;

    // A push: it leaves at its own width, just past the left edge, so it slides
    // out instead of shrinking to the narrow slot.
    expect(main.to).toEqual({ x: -(G.slots[0].w + G.gap), w: G.slots[0].w });
    expect(main.edgeLeft).toBe(true);
    expect(ghost.from).toEqual(offRight(G));
    expect(ghost.to).toEqual(G.slots[3]);
    expect(planned.filter((e) => e.ghost)).toHaveLength(1);
  });

  it("queues the copies of a far step one column apart instead of piling them", () => {
    const planned = retarget(G, 4, 0, 2, restEntities(G, 4, 0));
    const ghosts = planned
      .filter((e) => e.ghost)
      .sort((a, b) => a.to.x - b.to.x);

    expect(ghosts.map((e) => e.item)).toEqual([0, 1]);
    // The copy landing nearest the front enters at the usual point; the next
    // one waits a narrow column plus a gap behind it.
    expect(ghosts[0].from).toEqual(offRight(G));
    expect(ghosts[1].from).toEqual({
      x: offRight(G).x + offRight(G).w + G.gap,
      w: offRight(G).w,
    });
  });

  it("queues the waiting main card with the seam copies", () => {
    for (const k of [2, 3]) {
      const planned = retarget(G, 5, 0, k, restEntities(G, 5, 0));
      const entrants = planned
        .filter((e) => e.item >= VISIBLE_SLOTS || e.ghost)
        .sort((a, b) => a.to.x - b.to.x);

      // The card waiting past the last slot lands first, so it leads the queue.
      expect(entrants.map((e) => e.item)).toEqual(k === 2 ? [4, 0] : [4, 0, 1]);
      entrants.forEach((e, index) => {
        expect(e.from.x).toBe(offRight(G).x + index * (offRight(G).w + G.gap));
        expect(e.from.w).toBe(offRight(G).w);
      });
    }
  });

  it("keeps every gap in the entering chain constant on a far step", () => {
    const linear = (t: number) => t;

    for (const k of [2, 3]) {
      const planned = retarget(G, 5, 0, k, restEntities(G, 5, 0));
      // The four cards that fill the slots after the step, in landing order:
      // the clicked card, the cards already in front of it, then the entrants.
      const chain = slotOrder(5, k)
        .slice(0, VISIBLE_SLOTS)
        .map((item, slot) =>
          planned.find(
            (e) =>
              e.item === item &&
              e.to.x === G.slots[slot].x &&
              e.to.w === G.slots[slot].w,
          )!,
        );
      const keys = chain.map(entityKey);

      for (const p of [0, 0.2, 0.5, 0.8, 1]) {
        const drawn = sampleEntities(planned, p * 1000, 1000, linear)
          .filter((e) => keys.includes(entityKey(e)))
          .sort((a, b) => a.from.x - b.from.x);
        const gaps = drawn
          .slice(1)
          .map(
            (e, index) =>
              e.from.x - (drawn[index].from.x + drawn[index].from.w),
          );

        expect(gaps).toHaveLength(VISIBLE_SLOTS - 1);
        for (const gap of gaps) expect(gap).toBeCloseTo(G.gap, 6);
      }
    }
  });

  it("holds the 12px gutter between every adjacent pair for every click target", () => {
    const linear = (t: number) => t;

    for (const k of [1, 2, 3]) {
      const planned = retarget(G, 5, 0, k, restEntities(G, 5, 0));

      for (let step = 0; step <= 200; step++) {
        const p = step / 200;
        const drawn = sampleEntities(planned, p * 1000, 1000, linear)
          .map((e) => ({ ...e, x: e.from.x, w: e.from.w }))
          .filter((e) => e.x + e.w > -G.gap && e.x < G.rowWidth + G.gap)
          .sort((a, b) => a.x - b.x);

        for (let i = 1; i < drawn.length; i++) {
          const gap = drawn[i].x - (drawn[i - 1].x + drawn[i - 1].w);
          expect(
            gap,
            `click ${k} at ${p}: ${entityKey(drawn[i - 1])} -> ${entityKey(drawn[i])}`,
          ).toBeGreaterThanOrEqual(G.gap - 1e-6);
        }
      }
    }
  });

  it("keeps the 12px gutter when the 3rd card is clicked again mid-step", () => {
    const linear = (t: number) => t;
    const running = advance(0, 2, 5);
    const after = advance(running, 2, 5);
    const chainOf = (planned: Entity[]) =>
      slotOrder(5, after)
        .slice(0, VISIBLE_SLOTS)
        .map((item, slot) =>
          planned.find(
            (e) =>
              e.item === item &&
              e.to.x === G.slots[slot].x &&
              e.to.w === G.slots[slot].w,
          )!,
        );

    for (const timing of [0.05, 0.1, 0.25, 0.5, 0.75]) {
      const first = retarget(G, 5, 0, 2, restEntities(G, 5, 0));
      const midway = sampleEntities(first, timing * 1000, 1000, linear);
      const replanned = retarget(G, 5, running, 2, midway);
      const chain = chainOf(replanned);
      const keys = chain.map(entityKey);

      for (let step = 0; step <= 100; step++) {
        const p = step / 100;
        const drawn = sampleEntities(replanned, p * 1000, 1000, linear)
          .filter((e) => keys.includes(entityKey(e)))
          .filter((e) => e.from.x < G.rowWidth && e.from.x + e.from.w > 0)
          .sort((a, b) => a.from.x - b.from.x);

        for (let i = 1; i < drawn.length; i++) {
          const gap =
            drawn[i].from.x - (drawn[i - 1].from.x + drawn[i - 1].from.w);
          expect(
            gap,
            `retarget at ${timing}, ${p}: ` +
              `${entityKey(drawn[i - 1])} -> ${entityKey(drawn[i])}`,
          ).toBeGreaterThanOrEqual(G.gap - 1e-6);
        }
      }
    }
  });

  it("keeps the 12px gutter through three mid-step clicks on the 3rd card", () => {
    const linear = (t: number) => t;

    for (const timings of [
      [0.1, 0.1, 0.1],
      [0.25, 0.2, 0.15],
      [0.5, 0.25, 0.1],
    ]) {
      let offset = 0;
      let plan = retarget(G, 5, 0, 2, restEntities(G, 5, 0));
      for (const timing of timings) {
        const midway = sampleEntities(plan, timing * 1000, 1000, linear);
        offset = advance(offset, 2, 5);
        plan = retarget(G, 5, offset, 2, midway);
      }

      const after = advance(offset, 2, 5);
      const chain = slotOrder(5, after)
        .slice(0, VISIBLE_SLOTS)
        .map((item, slot) =>
          plan.find(
            (e) =>
              e.item === item &&
              e.to.x === G.slots[slot].x &&
              e.to.w === G.slots[slot].w,
          )!,
        );
      const keys = chain.map(entityKey);

      for (let step = 0; step <= 100; step++) {
        const p = step / 100;
        const drawn = sampleEntities(plan, p * 1000, 1000, linear)
          .filter((e) => keys.includes(entityKey(e)))
          .filter((e) => e.from.x < G.rowWidth && e.from.x + e.from.w > 0)
          .sort((a, b) => a.from.x - b.from.x);

        for (let i = 1; i < drawn.length; i++) {
          const gap =
            drawn[i].from.x - (drawn[i - 1].from.x + drawn[i - 1].from.w);
          expect(
            gap,
            `three clicks ${timings.join("/")} at ${p}: ` +
              `${entityKey(drawn[i - 1])} -> ${entityKey(drawn[i])}`,
          ).toBeGreaterThanOrEqual(G.gap - 1e-6);
        }
      }
    }
  });

  it("keeps the 12px gutter when the 4th card is clicked again mid-step", () => {
    const linear = (t: number) => t;
    const running = advance(0, 3, 5);

    for (const timing of [0.05, 0.15, 0.3, 0.5, 0.75]) {
      const first = retarget(G, 5, 0, 3, restEntities(G, 5, 0));
      const midway = sampleEntities(first, timing * 1000, 1000, linear);
      const replanned = retarget(G, 5, running, 3, midway);

      // Every card drawn at all, including the faded edge copies, not just the
      // four that land in the slots: an already-leaving copy must never be
      // dragged back across the cards still in the row.
      for (let step = 0; step <= 200; step++) {
        const p = step / 200;
        const drawn = sampleEntities(replanned, p * 1000, 1000, linear)
          .filter((e) => e.from.x < G.rowWidth && e.from.x + e.from.w > 0)
          .sort((a, b) => a.from.x - b.from.x);

        for (let i = 1; i < drawn.length; i++) {
          const gap =
            drawn[i].from.x - (drawn[i - 1].from.x + drawn[i - 1].from.w);
          expect(
            gap,
            `retarget at ${timing}, ${p}: ` +
              `${entityKey(drawn[i - 1])} -> ${entityKey(drawn[i])}`,
          ).toBeGreaterThanOrEqual(G.gap - 1e-6);
        }
      }
    }
  });

  it("keeps the 12px gutter through three mid-step clicks on the 4th card", () => {
    const linear = (t: number) => t;

    for (const timings of [
      [0.1, 0.1, 0.1],
      [0.25, 0.2, 0.15],
      [0.5, 0.25, 0.1],
      [0.3, 0.6, 0.9],
    ]) {
      let offset = 0;
      let plan = retarget(G, 5, 0, 3, restEntities(G, 5, 0));
      for (const timing of timings) {
        const midway = sampleEntities(plan, timing * 1000, 1000, linear);
        offset = advance(offset, 3, 5);
        plan = retarget(G, 5, offset, 3, midway);
      }

      for (let step = 0; step <= 200; step++) {
        const p = step / 200;
        const drawn = sampleEntities(plan, p * 1000, 1000, linear)
          .filter((e) => e.from.x < G.rowWidth && e.from.x + e.from.w > 0)
          .sort((a, b) => a.from.x - b.from.x);

        for (let i = 1; i < drawn.length; i++) {
          const gap =
            drawn[i].from.x - (drawn[i - 1].from.x + drawn[i - 1].from.w);
          expect(
            gap,
            `three clicks ${timings.join("/")} at ${p}: ` +
              `${entityKey(drawn[i - 1])} -> ${entityKey(drawn[i])}`,
          ).toBeGreaterThanOrEqual(G.gap - 1e-6);
        }
      }
    }
  });

  it("pushes a far step's leaving cards out as one group, gaps kept", () => {
    for (const k of [2, 3]) {
      const planned = retarget(G, 4, 0, k, restEntities(G, 4, 0));
      const leaving = planned
        .filter((e) => e.edgeLeft)
        .sort((a, b) => a.from.x - b.from.x);

      expect(leaving).toHaveLength(k);
      // Every leaving card travels as far as the card taking slot 0, so none
      // catches up with (and slides over) the one ahead of it.
      for (const e of leaving) expect(e.from.x - e.to.x).toBe(G.slots[k].x);
      // The last of them ends just past the left edge.
      const last = leaving.at(-1)!;
      expect(last.to.x + last.to.w).toBe(-G.gap);
    }
  });

  it("runs far steps longer, one-slot steps either way unchanged", () => {
    expect(stepDuration(900, 1)).toBe(900);
    expect(stepDuration(900, -1)).toBe(900);
    expect(stepDuration(900, 2)).toBe(1035);
    expect(stepDuration(900, 3)).toBe(1170);
  });

  it("moves everything else one slot forward with no copy", () => {
    const planned = retarget(G, 4, 0, 1, restEntities(G, 4, 0));

    expect(planned.find((e) => e.item === 1)!.to).toEqual(G.slots[0]);
    expect(planned.find((e) => e.item === 3)!.to).toEqual(G.slots[2]);
  });

  it("wraps the other way on a backward step", () => {
    const planned = retarget(G, 4, 0, -1, restEntities(G, 4, 0));
    const ghost = planned.find((e) => e.ghost)!;

    expect(ghost.item).toBe(3);
    expect(ghost.from).toEqual(exitLeft(G));
    expect(ghost.to).toEqual(G.slots[0]);
    expect(planned.find((e) => e.item === 3 && !e.ghost)!.to).toEqual(
      offRight(G),
    );
  });

  it("only slides in from the right for more than four items", () => {
    const planned = retarget(G, 6, 0, 1, restEntities(G, 6, 0));

    expect(planned.filter((e) => e.ghost)).toHaveLength(0);
    expect(planned.find((e) => e.item === 4)!.from).toEqual(offRight(G));
    expect(planned.find((e) => e.item === 4)!.to).toEqual(G.slots[3]);
    expect(planned.find((e) => e.item === 0)!.to).toEqual({
      x: -(G.slots[0].w + G.gap),
      w: G.slots[0].w,
    });
  });
});

describe("interrupt", () => {
  it("retargets from the current pose with one entity per item", () => {
    const first = retarget(G, 4, 0, 1, restEntities(G, 4, 0));
    const midway = sampleEntities(first, 150, 1000, SMOOTH.fn);
    const second = retarget(G, 4, 1, 1, midway);

    // No pile-up: still one main per item, plus at most one copy per item.
    const keys = second.map(entityKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(second.filter((e) => !e.ghost)).toHaveLength(4);

    // No snap back: each card starts exactly where it was drawn.
    for (const e of second) {
      const before = midway.find((m) => entityKey(m) === entityKey(e));
      if (before) expect(e.from).toEqual(before.from);
    }

    // Item 2 was heading for slot 1 and is now headed for slot 0.
    expect(second.find((e) => e.item === 2 && !e.ghost)!.to).toEqual(
      G.slots[0],
    );
  });

  it("carries the entering seam copy one more slot on a second backward step, never the parked main across the row", () => {
    const first = retarget(G, 8, 0, -1, restEntities(G, 8, 0));
    const midway = sampleEntities(first, 100, 1000, SMOOTH.fn);
    const second = retarget(G, 8, advance(0, -1, 8), -1, midway);
    const landing = second.filter(
      (e) => e.item === 7 && e.to.x === G.slots[1].x,
    );
    const parked = second.find((e) => e.item === 7 && !e.ghost)!;

    expect(landing).toHaveLength(1);
    expect(landing[0].ghost).toBe(true);
    // The copy drawn inside the row leads; the main waiting past it stays put.
    expect(landing[0].from.x).toBeLessThan(G.rowWidth);
    expect(parked.to).toEqual(offRight(G));
    // No card travels more than a slot or two from where it is drawn.
    for (const e of second) {
      expect(Math.abs(e.to.x - e.from.x)).toBeLessThan(G.rowWidth * 0.9);
    }
  });

  it("brings a card that was leaving left straight back when the step reverses, not across the row", () => {
    const first = retarget(G, 8, 0, 1, restEntities(G, 8, 0));
    const midway = sampleEntities(first, 150, 1000, SMOOTH.fn);
    const back = retarget(G, 8, 1, -1, midway);
    const drawn = midway.find((e) => e.item === 0 && !e.ghost)!;
    const mine = back.filter((e) => e.item === 0);

    expect(mine).toHaveLength(1);
    expect(mine[0].ghost).toBe(false);
    expect(mine[0].from).toEqual(drawn.from);
    expect(mine[0].to).toEqual(G.slots[0]);
    for (const e of back) {
      expect(Math.abs(e.to.x - e.from.x)).toBeLessThan(G.rowWidth * 0.9);
    }
  });

  it("keeps a card that already left the row leaving when the step reverses, instead of sweeping it to the far right", () => {
    const first = retarget(G, 8, 0, 1, restEntities(G, 8, 0));
    const mid1 = sampleEntities(first, 600, 1000, SMOOTH.fn);
    const second = retarget(G, 8, 1, 1, mid1);
    const mid2 = sampleEntities(second, 400, 1000, SMOOTH.fn);
    const back = retarget(G, 8, 2, -1, mid2);

    for (const e of back) {
      expect(Math.abs(e.to.x - e.from.x)).toBeLessThan(G.rowWidth * 0.9);
    }
    const gone = back.find((e) => e.item === 0 && !e.ghost)!;
    expect(gone.to.x).toBeLessThanOrEqual(0);
  });

  it("lands every item on its slot after two quick steps", () => {
    const first = retarget(G, 4, 0, 1, restEntities(G, 4, 0));
    const midway = sampleEntities(first, 100, 1000, SMOOTH.fn);
    const second: Entity[] = retarget(G, 4, 1, 1, midway);
    const offset = advance(advance(0, 1, 4), 1, 4);

    for (let item = 0; item < 4; item++) {
      const slot = slotOf(item, offset, 4);
      const ends = second.filter((e) => e.item === item).map((e) => e.to);
      expect(ends).toContainEqual(G.slots[slot]);
    }
  });
});

describe("edgeLeftKeys", () => {
  it("follows how far the card's left edge has crossed the column's edge", () => {
    // The feature, resting on the edge, leaving 765px out: full strength after
    // one fade width, not on the run's clock.
    expect(edgeLeftKeys(0, -765, 34)).toEqual([
      { offset: 0, value: 0 },
      { offset: 34 / 765, value: 1 },
      { offset: 1, value: 1 },
    ]);
    // Slot 1 on a step of two: nothing until it reaches the edge.
    expect(edgeLeftKeys(765, -192, 34)).toEqual([
      { offset: 0, value: 0 },
      { offset: 765 / 957, value: 0 },
      { offset: 799 / 957, value: 1 },
      { offset: 1, value: 1 },
    ]);
    // A card already part-way out (a click mid-run) starts from where it is.
    expect(edgeLeftKeys(-17, -765, 34)).toEqual([
      { offset: 0, value: 0.5 },
      { offset: 17 / 748, value: 1 },
      { offset: 1, value: 1 },
    ]);
    expect(edgeLeftKeys(-100, -765, 34)).toEqual([
      { offset: 0, value: 1 },
      { offset: 1, value: 1 },
    ]);
  });
});

describe("crossesRight", () => {
  // 1136px column (1440 viewport): rest slot 3 at 1052..1136, the seam's
  // waiting place at 1148.
  const W = 1136;
  const pose = (x: number, w: number) => ({ x, w });

  it("is the drawn right edge past the column's edge at either end of the run", () => {
    // Resting on the edge: not crossing (its shadow and ring are kept).
    expect(crossesRight({ from: pose(1052, 84), to: pose(1052, 84) }, W)).toBe(
      false,
    );
    // The 4th card the hover peek pushes out, and the seam copy coming in.
    expect(crossesRight({ from: pose(1052, 84), to: pose(1148, 84) }, W)).toBe(
      true,
    );
    expect(crossesRight({ from: pose(1148, 84), to: pose(1052, 84) }, W)).toBe(
      true,
    );
    // A card moving left inside the column, and one leaving left.
    expect(crossesRight({ from: pose(1052, 84), to: pose(957, 83) }, W)).toBe(
      false,
    );
    expect(crossesRight({ from: pose(0, 753), to: pose(-765, 753) }, W)).toBe(
      false,
    );
  });

  it("uses the drawn width, not the wider box a moving card is laid out in", () => {
    // Slot 3 growing into a 180px slot: its box is 180 wide from x = 1052, far
    // past the edge, but it is drawn 84 wide there, so it never crosses. And
    // sub-pixel rounding on the edge is not a crossing.
    expect(crossesRight({ from: pose(1052, 84), to: pose(869, 180) }, W)).toBe(
      false,
    );
    expect(
      crossesRight({ from: pose(1052, 84.4), to: pose(1052, 84) }, W),
    ).toBe(false);
  });
});
