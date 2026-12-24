import { describe, expect, it } from "vitest";
import {
  GAP,
  STACK_TOLERANCE,
  advance,
  bezierSpec,
  easeSpec,
  entityKey,
  mod,
  planStep,
  restEntities,
  restPlan,
  retargetSpec,
  sampleEntities,
  stepDuration,
  worstOverlap,
} from "./carousel-math";
import type { Ease, Entity, Geometry } from "./carousel-math";

/**
 * The plan to rest (pf-3x9.144): whatever a run is cut short at, the cards go
 * home from the poses they are drawn at, in the order they are drawn in.
 */
const ROW: Geometry = {
  slots: [
    { x: 0, w: 753 },
    { x: 765, w: 180 },
    { x: 957, w: 83 },
    { x: 1052, w: 84 },
  ],
  rowWidth: 1136,
  gap: GAP,
};
/** The phone stack at 412x915: x from the bottom edge, w the height. */
const STACK: Geometry = {
  slots: [
    { x: 0, w: 580 },
    { x: 592, w: 100 },
    { x: 704, w: 100 },
  ],
  rowWidth: 804,
  gap: GAP,
};
const STEP = easeSpec("quick", [0, 0, 1, 1]);
const LINEAR = bezierSpec([0, 0, 1, 1]);
const SETTLE_MS = 350;

type Run = { entities: Entity[]; duration: number; ease: Ease };

const at = (run: Run, ms: number) =>
  sampleEntities(run.entities, ms, run.duration, run.ease);
const visible = (g: Geometry, e: Entity) =>
  e.from.x < g.rowWidth && e.from.x + e.from.w > 0;

/** Everything a glide home must hold to, from `drawn` to rest at `offset`. */
function checkRest(
  g: Geometry,
  n: number,
  offset: number,
  drawn: Entity[],
  label: string,
  shift = 0,
): Run {
  const plan = restPlan(g, n, offset, drawn, shift);
  const keys = plan.map(entityKey);
  expect(new Set(keys).size, `${label}: one entity per element`).toBe(
    keys.length,
  );
  for (let item = 0; item < n; item++)
    expect(keys, `${label}: real card ${item}`).toContain(`m${item}`);

  // Nothing on screen jumps, and nothing on screen is dropped.
  for (const e of drawn.filter((e) => visible(g, e))) {
    const planned = plan.find((o) => entityKey(o) === entityKey(e));
    expect(planned?.from, `${label}: ${entityKey(e)} starts as drawn`).toEqual(
      e.from,
    );
  }
  // Nothing appears inside the row out of nowhere.
  for (const e of plan.filter((e) => visible(g, e))) {
    const was = drawn.find((o) => entityKey(o) === entityKey(e));
    expect(was?.from, `${label}: ${entityKey(e)} was there`).toEqual(e.from);
  }

  const run = { entities: plan, duration: SETTLE_MS, ease: LINEAR.fn };
  const start = worstOverlap(g, drawn);
  let worst = 0;
  for (let i = 0; i <= 60; i++)
    worst = Math.max(worst, worstOverlap(g, at(run, (i / 60) * SETTLE_MS)));
  expect(worst, `${label}: overlap`).toBeLessThanOrEqual(
    Math.max(start, STACK_TOLERANCE) + 0.01,
  );

  // It lands on exactly the rest arrangement.
  const end = at(run, SETTLE_MS)
    .filter((e) => e.from.x < g.rowWidth + shift && e.from.x + e.from.w > 0)
    .sort((a, b) => a.from.x - b.from.x);
  expect(
    end.map((e) => e.item),
    `${label}: lands`,
  ).toEqual(
    g.slots
      .slice(0, Math.min(n, g.slots.length))
      .map((_, s) => mod(offset + s, n)),
  );
  end.forEach((e, s) => {
    expect(e.from.x).toBeCloseTo(g.slots[s].x + shift, 6);
    expect(e.from.w).toBeCloseTo(g.slots[s].w, 6);
  });
  return run;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("restPlan", () => {
  it("is the rest arrangement, still, when nothing has moved", () => {
    for (const g of [ROW, STACK]) {
      const rest = restEntities(g, 9, 4);
      const plan = restPlan(g, 9, 4, rest);
      expect(plan).toHaveLength(9);
      expect(
        plan.every((e) => e.from.x === e.to.x && e.from.w === e.to.w),
      ).toBe(true);
    }
  });

  // Desktop repro: ArrowLeft three times (or two), then Right ~100ms apart. The
  // Right cannot be re-aimed cleanly, so the run in flight has to finish first.
  it("finishes a reversed burst without sending a card back across the row", () => {
    const n = 9;
    for (const [k, count] of [
      [1, 2],
      [1, 3],
      [-1, 2],
      [-1, 3],
    ]) {
      for (const gap of [80, 100, 120, 150]) {
        let offset = 0;
        let run: Run | null = null;
        for (let i = 0; i < count; i++) {
          const rest = restEntities(ROW, n, offset);
          const drawn = run ? at(run, gap) : rest;
          const { planned } = planStep(ROW, n, offset, k, drawn, run && rest);
          offset = advance(offset, k, n);
          run = {
            entities: planned,
            duration: 900,
            ease: run ? retargetSpec(1).fn : STEP.fn,
          };
        }
        checkRest(ROW, n, offset, at(run!, gap), `${count}x${k} at ${gap}ms`);
      }
    }
  });

  // Phone repro: a committed swipe is caught by a second drag, which lets go
  // before it commits, so the cards go home to where the first swipe was going.
  it("lets go of a caught stack without the cards crossing", () => {
    const n = 9;
    for (const first of [1, -1] as const)
      for (const second of [1, -1] as const)
        for (const caught of [40, 120, 300, 600])
          for (const p of [0, 0.1, 0.4]) {
            const step = planStep(
              STACK,
              n,
              0,
              first,
              restEntities(STACK, n, 0),
              null,
            ).planned;
            const offset = advance(0, first, n);
            const drawn = at(
              { entities: step, duration: 900, ease: STEP.fn },
              caught,
            );
            const drag = planStep(
              STACK,
              n,
              offset,
              second,
              drawn,
              restEntities(STACK, n, offset),
            );
            if (drag.snapped) continue;
            const held = at(
              { entities: drag.planned, duration: 900, ease: LINEAR.fn },
              p * 900,
            );
            checkRest(
              STACK,
              n,
              offset,
              held,
              `${first} caught at ${caught}, ${second} held at ${p}`,
            );
          }
  });

  it("holds for any run of steps, catches, turns and glides, on both axes", () => {
    let glides = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const r = rng(seed);
      const g = seed % 2 ? ROW : STACK;
      const n = g.slots.length + 1 + Math.floor(r() * 8);
      let offset = 0;
      let run: Run | null = null;

      for (let press = 0; press < 16; press++) {
        const label = `seed ${seed} n=${n} press ${press}`;
        const wait = 15 + r() * 260;
        const done = !run || wait >= run.duration;
        const rest = restEntities(g, n, offset);
        const drawn = done ? rest : at(run!, wait);
        const drag = r() < 0.4;
        const k = drag
          ? r() < 0.5
            ? 1
            : -1
          : [1, -1, 1, -1, 2, -2][Math.floor(r() * 6)];
        const { planned, snapped } = planStep(
          g,
          n,
          offset,
          k,
          drawn,
          done ? null : rest,
        );

        if (snapped || r() < 0.2) {
          // Cut short: glide home to where the run was going.
          run = checkRest(g, n, offset, drawn, `${label} cut`);
          glides++;
          continue;
        }
        const next: Run = {
          entities: planned,
          duration: stepDuration(900, k),
          ease: drag ? LINEAR.fn : done ? STEP.fn : retargetSpec(r() * 4).fn,
        };
        if (drag && r() < 0.6) {
          // Let go before it commits.
          const held = at(next, r() * next.duration * 0.6);
          run = checkRest(g, n, offset, held, `${label} let go`);
          glides++;
          continue;
        }
        offset = advance(offset, k, n);
        run = next;
      }
    }
    expect(glides).toBeGreaterThan(1500);
  });
});
