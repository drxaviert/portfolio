import { describe, expect, it } from "vitest";
import { openStrip } from "@/components/canvas/viewer-swipe";
import {
  stagePages,
  turnRole,
  updateStage,
  type StageAction,
  type Stage,
} from "./turn";

const open = (index: number, count: number, touch = false): Stage =>
  run(
    { strip: openStrip(index, count, { loop: true }), turn: null },
    count,
    ...(touch ? [{ type: "neighbours", on: true } as const] : []),
  );
function run(stage: Stage, count: number, ...actions: StageAction[]) {
  return actions.reduce((at, action) => updateStage(at, action, count), stage);
}
const turn = (by: -1 | 1, seen = true) => ({ type: "turn", by, seen }) as const;
const show = { type: "show" } as const;
const over = { type: "over" } as const;

/** The frames in the turn: which piece, and what it does. */
const roles = (stage: Stage) =>
  stagePages(stage)
    .map((page) => [page.index, turnRole(stage, page)])
    .filter(([, role]) => role);

describe("a step in place", () => {
  it("holds the old piece until the new one is ready, then changes them", () => {
    let stage = run(open(0, 5), 5, turn(1));
    const [old] = stagePages(stage);
    expect(stage.strip.current.index).toBe(1);
    expect(roles(stage)).toEqual([
      [0, "hold"],
      [1, "wait"],
    ]);

    stage = run(stage, 5, show);
    expect(roles(stage)).toEqual([
      [0, "out"],
      [1, "in"],
    ]);
    expect(stage.turn!.from).toBe(old);

    stage = run(stage, 5, over);
    expect(stagePages(stage).map((page) => page.index)).toEqual([1]);
  });

  it("goes round both ends, and nowhere in a study of one", () => {
    expect(run(open(4, 5), 5, turn(1)).strip.current.index).toBe(0);
    expect(run(open(0, 5), 5, turn(-1)).strip.current.index).toBe(4);
    const one = open(0, 1);
    expect(run(one, 1, turn(1))).toBe(one);
  });

  it("goes round the ends of a strip that has them too", () => {
    const at = (index: number): Stage => ({
      strip: openStrip(index, 5),
      turn: null,
    });
    const last = run(at(4), 5, turn(1));
    // Its place on such a strip is its index.
    expect(last.strip.current).toMatchObject({ index: 0, place: 0 });
    expect(roles(last)).toEqual([
      [0, "wait"],
      [4, "hold"],
    ]);
    expect(run(at(0), 5, turn(-1)).strip.current.place).toBe(4);
    // And back again is the same frame, turned round.
    expect(run(last, 5, show, turn(-1)).strip.current.index).toBe(4);
  });

  it("uses the frame a finger's neighbour already has", () => {
    const stage = open(2, 5, true);
    const beside = stage.strip.pages.find((page) => page.index === 3)!;
    const next = run(stage, 5, turn(1));
    expect(next.strip.current).toBe(beside);
    expect(stagePages(next).map((page) => page.index)).toEqual([2, 3, 4]);
  });

  it("drops the piece that shows the least when steps follow fast", () => {
    // The second piece never got on screen: the first one still gives way.
    const early = run(open(0, 5), 5, turn(1), turn(1, false));
    expect(roles(early)).toEqual([
      [0, "hold"],
      [2, "wait"],
    ]);

    // The second piece had taken over: it gives way, and the first is gone.
    const late = run(open(0, 5), 5, turn(1), show, turn(1, true));
    expect(roles(late)).toEqual([
      [1, "hold"],
      [2, "wait"],
    ]);
  });

  it("never mounts more than two frames without a finger, whatever the run", () => {
    for (const count of [2, 3, 7, 26]) {
      let stage = open(0, count);
      let index = 0;
      const moves = [1, 1, -1, 1, 1, 1, -1, -1, -1, 1, -1, -1] as const;
      moves.forEach((by, i) => {
        stage = run(stage, count, turn(by, i % 3 > 0));
        if (i % 2) stage = run(stage, count, show);
        index = (index + by + count) % count;

        expect(stage.strip.current.index).toBe(index);
        const pages = stagePages(stage);
        expect(pages.length).toBeLessThanOrEqual(2);
        expect(new Set(pages.map((page) => page.id)).size).toBe(pages.length);
      });
      stage = run(stage, count, show, over);
      expect(stagePages(stage)).toEqual([stage.strip.current]);
    }
  });

  it("turns round with the frames it has, the same one on top", () => {
    const there = run(open(0, 5), 5, turn(1), show);
    const [first, second] = stagePages(there);
    const back = run(there, 5, turn(-1));

    expect(back.strip.current).toBe(first);
    expect(back.turn).toEqual({
      from: second,
      shown: true,
      top: second.id,
    });
    // And round again.
    const again = run(back, 5, turn(1));
    expect(again.strip.current).toBe(second);
    expect(again.turn).toMatchObject({ from: first, top: second.id });
  });

  it("goes back without a change to a piece that never gave way", () => {
    const stage = run(open(0, 5), 5, turn(1), turn(-1, false));
    expect(stage.strip.current.index).toBe(0);
    expect(stage.turn).toBeNull();
    expect(stagePages(stage)).toHaveLength(1);
  });

  it("undoes to the piece on screen, also when it is two back", () => {
    const stage = run(open(0, 5), 5, turn(1), turn(1, false), { type: "undo" });
    expect(stage.strip.current.index).toBe(0);
    expect(stage.turn).toBeNull();
  });

  it("goes on while the neighbours come in, and ends when a swipe commits", () => {
    const stage = run(open(1, 5), 5, turn(1), show);
    const touched = run(stage, 5, { type: "neighbours", on: true });
    expect(touched.turn).toBe(stage.turn);
    expect(stagePages(touched).map((page) => page.index)).toEqual([1, 2, 3]);

    const swiped = run(touched, 5, { type: "commit", by: 1 });
    expect(swiped.turn).toBeNull();
    expect(swiped.strip.moving).toBe(true);
  });
});
