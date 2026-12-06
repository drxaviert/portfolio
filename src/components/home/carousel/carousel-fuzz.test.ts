import { describe, expect, it } from "vitest";
import {
  GAP,
  STACK_TOLERANCE,
  VISIBLE_SLOTS,
  RETARGET_BEZIER,
  advance,
  bezierSpec,
  easeSpec,
  planStep,
  retarget,
  restEntities,
  sampleEntities,
  slotOf,
  slotPose,
  stepDuration,
  worstOverlap,
} from "./carousel-math";
import type { Entity, Geometry } from "./carousel-math";

/**
 * Sequence fuzz (pf-3x9.54): fast arrow presses in either direction, held or
 * mixed, drive the same plan the carousel runs (`planStep` on the cards as
 * drawn). Whatever the sequence, no two visible cards may overlap on any frame,
 * no card may fly further than the row is wide, and every run must end with the
 * four slots held by four different items.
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
const FIRST = easeSpec("smooth", [0.5, 0, 0.1, 1]);
const INTERRUPT = bezierSpec(RETARGET_BEZIER);
const BASE_MS = 900;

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

type Run = {
  entities: Entity[];
  t0: number;
  duration: number;
  ease: (t: number) => number;
};

function play(n: number, keys: number[], gaps: number[]) {
  let offset = 0;
  let now = 0;
  let run: Run | null = null;
  let worst = 0;
  let travel = 0;
  let snaps = 0;

  keys.forEach((k, index) => {
    const wait = gaps[index];
    for (let t = 0; t < wait; t += 8) {
      if (run && now + t - run.t0 < run.duration) {
        const sample = sampleEntities(
          run.entities,
          now + t - run.t0,
          run.duration,
          run.ease,
        );
        worst = Math.max(worst, worstOverlap(G, sample));
      }
    }
    now += wait;
    if (run && now - run.t0 >= run.duration) run = null;

    const prev = offset;
    offset = advance(offset, k, n);
    const rest = restEntities(G, n, prev);
    const current = run
      ? sampleEntities(run.entities, now - run.t0, run.duration, run.ease)
      : rest;
    const { planned, snapped } = planStep(
      G,
      n,
      prev,
      k,
      current,
      run ? rest : null,
    );
    if (snapped) snaps += 1;

    for (const e of planned) {
      travel = Math.max(travel, Math.abs(e.to.x - e.from.x));
    }

    // The run lands with each slot held by exactly one item.
    for (let slot = 0; slot < VISIBLE_SLOTS; slot++) {
      const items = new Set(
        planned
          .filter((e) => Math.abs(e.to.x - slotPose(G, slot).x) < 0.5)
          .map((e) => e.item),
      );
      expect(items.size, `slot ${slot} after press ${index}`).toBe(1);
      expect([...items][0]).toBe(slotOrderItem(n, offset, slot));
    }

    run = {
      entities: planned,
      t0: now,
      duration: stepDuration(BASE_MS, k),
      ease: (run ? INTERRUPT : FIRST).fn,
    };
  });

  // Let the last run finish and check its own frames too.
  if (run) {
    const last: Run = run;
    for (let t = 0; t <= last.duration; t += 8) {
      worst = Math.max(
        worst,
        worstOverlap(
          G,
          sampleEntities(last.entities, t, last.duration, last.ease),
        ),
      );
    }
  }

  return { worst, travel, snaps };
}

function slotOrderItem(n: number, offset: number, slot: number) {
  for (let item = 0; item < n; item++) {
    if (slotOf(item, offset, n) === slot) return item;
  }
  return -1;
}

describe("rapid arrow presses (pf-3x9.54)", () => {
  it("never stacks cards, flies them across, or double-books a slot", () => {
    let snappedSomewhere = false;

    for (let seed = 1; seed <= 160; seed++) {
      const r = rng(seed);
      const mode = seed % 4;
      const label = `seed ${seed} ${["held right", "held left", "mixed", "mixed"][mode]}`;
      const n = 6 + Math.floor(r() * 12);
      const presses = 14;
      // Key repeat is ~30 ms; mixed taps are anything up to a quarter of a run.
      const keys = Array.from({ length: presses }, () =>
        mode === 0 ? 1 : mode === 1 ? -1 : r() < 0.5 ? 1 : -1,
      );
      const gaps = Array.from({ length: presses }, () =>
        mode < 2 ? 25 + r() * 20 : 20 + r() * 200,
      );
      const out = play(n, keys, gaps);

      expect(out.worst, `${label} n=${n} overlap`).toBeLessThanOrEqual(
        STACK_TOLERANCE + 0.01,
      );
      expect(out.travel, `${label} n=${n} travel`).toBeLessThanOrEqual(
        G.rowWidth + GAP + 1,
      );
      if (out.snaps > 0) snappedSomewhere = true;
    }

    // The fallback is the thing under test; the fuzz must actually reach it.
    expect(snappedSomewhere).toBe(true);
  });

  it("lines a backward interrupt's entering copies up in order, and sends the cards it pushes out together", () => {
    const n = 12;
    const first = retarget(G, n, 0, -1, restEntities(G, n, 0));
    const drawn = sampleEntities(first, 120, 900, FIRST.fn);
    const second = retarget(G, n, advance(0, -1, n), -1, drawn);

    // Two copies enter from the left; the one bound for the wide slot starts
    // left of the one bound for the second slot, not on the same spot.
    const entering = second
      .filter((e) => e.ghost)
      .sort((a, b) => a.to.x - b.to.x);
    expect(entering).toHaveLength(2);
    expect(entering[0].from.x + entering[0].from.w + GAP).toBeLessThanOrEqual(
      entering[1].from.x + 0.01,
    );

    // The cards leaving right keep their order and end apart, not on one spot.
    const leaving = second
      .filter((e) => !e.ghost && e.to.x >= G.rowWidth && e.from.x < e.to.x)
      .sort((a, b) => a.from.x - b.from.x);
    expect(leaving.length).toBeGreaterThan(1);
    for (let i = 1; i < leaving.length; i++) {
      expect(leaving[i].to.x).toBeGreaterThan(leaving[i - 1].to.x);
    }

    expect(planStep(G, n, advance(0, -1, n), -1, drawn, null).snapped).toBe(
      false,
    );
  });

  it("keeps a single clean interrupt as a retarget instead of snapping", () => {
    expect(play(10, [1, 1], [0, 120]).snaps).toBe(0);
    expect(play(10, [-1, -1], [0, 120]).snaps).toBe(0);
  });
});
