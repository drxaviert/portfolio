import { describe, expect, it } from "vitest";
import {
  mounted,
  restingRows,
  rowMotion,
  select,
  settle,
} from "./work-filter-model";

const order = ["p", "a", "b", "c"];
const phases = (rows: ReturnType<typeof restingRows>) =>
  Object.fromEntries(Object.entries(rows).map(([s, r]) => [s, r.phase]));

describe("filter row model", () => {
  it("sends leavers out bottom-up, drops them on arrival, then rests", () => {
    let rows = select(restingRows(order), ["a", "b", "c"], order);
    expect(phases(rows)).toEqual({
      p: "out",
      a: "present",
      b: "present",
      c: "present",
    });
    rows = settle(rows, "p", "gone", ["a", "b", "c"], order);
    expect(Object.keys(rows)).toEqual(["a", "b", "c"]);
  });

  it("staggers leavers from the last visible row up", () => {
    const rows = select(restingRows(order), [], order);
    expect(rowMotion(rows)).toEqual({
      c: { kind: "out", i: 0 },
      b: { kind: "out", i: 1 },
      a: { kind: "out", i: 2 },
      p: { kind: "out", i: 3 },
    });
  });

  it("mounts arrivals at once when nothing leaves, staggered top-down", () => {
    const rows = select(restingRows(["a", "b"]), order, order);
    expect(rowMotion(rows)).toEqual({
      p: { kind: "in", i: 0 },
      c: { kind: "in", i: 1 },
    });
    expect(settle(rows, "p", "rest", order, order).p.phase).toBe("present");
  });

  it("waits for every exit before a swap's arrivals mount", () => {
    let rows = select(restingRows(["p", "a"]), ["b", "c"], order);
    expect(phases(rows)).toEqual({ p: "out", a: "out" });
    rows = settle(rows, "a", "gone", ["b", "c"], order);
    expect(phases(rows)).toEqual({ p: "out" });
    rows = settle(rows, "p", "gone", ["b", "c"], order);
    expect(phases(rows)).toEqual({ b: "in", c: "in" });
  });

  it("keeps a staying row's phase and stagger through an interrupt", () => {
    const entering = select(restingRows(["a"]), ["a", "b"], order);
    const again = select(entering, ["a", "b", "c"], order);
    expect(again.b).toBe(entering.b);
  });

  it("turns a row that is still entering and leaves into an exit, not a cut", () => {
    const entering = select(restingRows(["a"]), ["a", "b"], order);
    const rows = select(entering, ["a"], order);
    expect(rows.b.phase).toBe("out");
  });

  it("turns a leaving row that is wanted again back to entering", () => {
    const out = select(restingRows(order), ["a"], order);
    const rows = select(out, ["p", "a"], order);
    expect(rows.p.phase).toBe("in");
    expect(rows.b.phase).toBe("out");
  });

  it("ignores a stale arrival for a row that has since turned", () => {
    const out = select(restingRows(order), ["a"], order);
    const back = select(out, ["p", "a"], order);
    expect(settle(back, "p", "gone", ["p", "a"], order)).toBe(back);
  });

  it("does nothing for an unchanged target", () => {
    const rows = restingRows(order);
    expect(select(rows, order, order)).toBe(rows);
  });

  it("counts only visible leavers and sends the rest at step 0", () => {
    const rows = select(restingRows(order), ["p"], order, new Set(["a", "b"]));
    expect(rows.c.i).toBe(0);
    expect(rows.b.i).toBe(0);
    expect(rows.a.i).toBe(1);
  });

  it("renders rows in list order", () => {
    const rows = select(restingRows(["a", "c"]), order, order);
    expect(
      mounted(
        order.map((slug) => ({ slug })),
        rows,
      ).map((w) => w.slug),
    ).toEqual(order);
  });
});
