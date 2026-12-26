import { describe, expect, it } from "vitest";
import {
  DOT_SLOTS,
  dotLook,
  moveRow,
  windowStart,
  type DotLook,
  type DotRow,
} from "./position-dots-model";

const MARK: Record<DotLook, string> = {
  on: "O",
  full: "o",
  near: "n",
  edge: "e",
  out: " ",
};

/** The row as text: O current, o full, n and e the taper. */
function row(count: number, index: number) {
  return Array.from({ length: Math.min(count, DOT_SLOTS) }, (_, slot) =>
    dotLook(slot, count, index),
  )
    .map((look) => MARK[look])
    .join("");
}

const walk = (count: number) =>
  Array.from({ length: count }, (_, index) => row(count, index));

describe("position dots: the window", () => {
  it("shows every piece of a small study at full size", () => {
    expect(walk(2)).toEqual(["Oo", "oO"]);
    expect(walk(3)).toEqual(["Ooo", "oOo", "ooO"]);
    expect(row(7, 0)).toBe("Ooooooo");
    expect(row(7, 6)).toBe("ooooooO");
  });

  it("tapers only on a side with more pieces beyond the row", () => {
    expect(walk(8)).toEqual([
      "Ooooone",
      "oOooone",
      "ooOoone",
      "oooOone",
      "enoOooo",
      "enooOoo",
      "enoooOo",
      "enooooO",
    ]);
    expect(row(26, 0)).toBe("Ooooone");
    expect(row(26, 12)).toBe("enoOone");
    expect(row(26, 25)).toBe("enooooO");
  });

  it("keeps the current piece on a full dot, with one lit dot in all", () => {
    for (const count of [2, 3, 7, 8, 9, 10, 26, 80]) {
      for (const [index, dots] of walk(count).entries()) {
        const start = windowStart(count, index);

        expect(dots.split("O"), `${count} at ${index}`).toHaveLength(2);
        expect(start).toBeGreaterThanOrEqual(0);
        expect(start + dots.length).toBeLessThanOrEqual(count);
      }
    }
  });

  it("draws nothing past the row's ends", () => {
    expect(dotLook(-1, 26, 12)).toBe("out");
    expect(dotLook(DOT_SLOTS, 26, 12)).toBe("out");
    expect(dotLook(3, 3, 0)).toBe("out");
  });
});

describe("position dots: moving the row", () => {
  const at = (count: number, index: number): DotRow => ({
    count,
    index,
    offset: 0,
  });

  it("slides one place with the window, and not at all near an end", () => {
    expect(moveRow(at(26, 12), 26, 13).offset).toBe(1);
    expect(moveRow(at(26, 12), 26, 11).offset).toBe(-1);
    expect(moveRow(at(26, 0), 26, 1).offset).toBe(0);
    expect(moveRow(at(26, 25), 26, 24).offset).toBe(0);
    expect(moveRow(at(7, 3), 7, 4).offset).toBe(0);
  });

  it("holds still on a wrap, both ways, at every length", () => {
    for (const count of [3, 7, 8, 26]) {
      expect(moveRow(at(count, count - 1), count, 0).offset).toBe(0);
      expect(moveRow(at(count, 0), count, count - 1).offset).toBe(0);
    }
  });

  it("never slides more than one place for one step, lap after lap", () => {
    let row = at(9, 0);

    for (let step = 1; step < 40; step += 1) {
      const next = moveRow(row, 9, step % 9);

      expect(Math.abs(next.offset - row.offset)).toBeLessThanOrEqual(1);
      row = next;
    }
  });

  it("holds still when the set itself changes", () => {
    expect(moveRow(at(26, 12), 9, 8).offset).toBe(0);
  });
});
