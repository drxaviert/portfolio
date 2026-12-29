import { afterEach, describe, expect, it } from "vitest";
import {
  clearEntrance,
  GRID_ROW_BEATS,
  placeItems,
  ROW_SPREAD_BEATS,
  rowItems,
  tagPlaces,
} from "./entrance-stagger";

/** The tops of `count` items laid out `columns` to a row. */
const tops = (count: number, columns: number) =>
  Array.from({ length: count }, (_, n) => Math.floor(n / columns) * 273);
/** Starts in beats, as work-list.css adds them up on the entrance's cap of 6. */
const starts = (count: number, columns: number) =>
  placeItems(tops(count, columns)).map(
    ({ i, x, per }) => 1 + x + Math.min(i, 6 + per - 2),
  );

describe("placeItems", () => {
  it("is the list's own cascade for one column: a beat a row, no offset", () => {
    expect(placeItems(tops(4, 1))).toEqual(
      [0, 1, 2, 3].map((i) => ({ i, x: 0, per: 1 })),
    );
    expect(starts(20, 1)).toEqual(
      Array.from({ length: 20 }, (_, n) => Math.min(n + 1, 6)),
    );
  });

  it.each([2, 3, 4, 5, 6])(
    "spreads every full row of %i the same, first item to last, evenly",
    (columns) => {
      const places = placeItems(tops(columns * 3, columns));
      places.forEach(({ i, x }, n) => {
        expect(i).toBe(Math.floor(n / columns) * GRID_ROW_BEATS);
        expect(x).toBeCloseTo(
          ((n % columns) / (columns - 1)) * ROW_SPREAD_BEATS,
        );
      });
    },
  );

  it("starts a short last row like any other", () => {
    expect(placeItems(tops(4, 3))[3]).toMatchObject({
      i: GRID_ROW_BEATS,
      x: 0,
    });
    expect(placeItems(tops(5, 3)).slice(3)).toMatchObject([
      { i: GRID_ROW_BEATS, x: 0 },
      { i: GRID_ROW_BEATS, x: ROW_SPREAD_BEATS },
    ]);
  });

  it.each([1, 2, 3, 4, 20])(
    "never starts a row before the one above it, %i items, any columns",
    (count) => {
      for (const columns of [1, 2, 3, 4, 5]) {
        const all = starts(count, columns);
        for (let n = columns; n < count; n += columns) {
          const gap = all[n] - all[n - columns];
          const beats = columns > 1 ? GRID_ROW_BEATS : 1;
          // A whole step each time, or none once the cap is reached.
          expect(gap === 0 || gap === beats).toBe(true);
        }
        // Four rows of tiles or six of a list: nothing waits longer.
        expect(Math.max(...all)).toBeLessThanOrEqual(7 + ROW_SPREAD_BEATS);
      }
    },
  );

  it("has nothing for nothing", () => {
    expect(placeItems([])).toEqual([]);
  });
});

describe("tagPlaces", () => {
  const root = document.documentElement;
  afterEach(() => {
    delete root.dataset.indexLayout;
  });

  it("numbers a list by its order without reading the layout, and undoes it", () => {
    const list = document.createElement("div");
    list.innerHTML = '<li class="wd-work-row-item"></li>'.repeat(3);
    const items = rowItems(list);
    items.forEach((item) =>
      Object.defineProperty(item, "offsetTop", {
        get: () => {
          throw new Error("read the layout");
        },
      }),
    );

    expect(tagPlaces(items)).toBe(3);
    expect(
      items.map((item) => item.style.getPropertyValue("--work-enter-i")),
    ).toEqual(["0", "1", "2"]);

    clearEntrance(list);
    expect(list.querySelector("[data-work-enter]")).toBeNull();
    expect(items[1].style.length).toBe(0);
  });
});
