import { describe, expect, it } from "vitest";
import {
  drawnOffset,
  fingerOffset,
  openStrip,
  releaseStep,
  rubberBand,
  rubberBandInverse,
  stripCentres,
  stripGoesOn,
  stripPages,
  swipeRoom,
  updateStrip,
  type Strip,
  type StripPage,
} from "./viewer-swipe";
import { fitBox } from "./transition";

const room = { next: 390, previous: 390 };

describe("releaseStep", () => {
  const release = (
    offset: number,
    velocity = 0,
    travel = offset,
    where = room,
  ) => releaseStep({ offset, travel, velocity, room: where });

  it("springs back under half the way and commits from half", () => {
    expect(release(-194)).toBe(0);
    expect(release(-195)).toBe(1);
    expect(release(194)).toBe(0);
    expect(release(195)).toBe(-1);
  });

  it("commits a short flick from 0.5px/ms", () => {
    expect(release(-20, -0.49)).toBe(0);
    expect(release(-20, -0.5)).toBe(1);
    expect(release(20, 0.5)).toBe(-1);
  });

  it("cancels when the finger flicks back, even past half", () => {
    expect(release(-250, 0.8)).toBe(0);
    expect(release(250, -0.8)).toBe(0);
  });

  it("steps again when a flick catches an item that is still arriving", () => {
    // 180px still to go from the right, flicked 60px further left.
    expect(release(120, -0.9, -60)).toBe(1);
    // Caught in the same place and thrown back: the previous item returns.
    expect(release(240, 0.9, 60)).toBe(-1);
  });

  it("goes back to the item it was leaving when caught and let go early", () => {
    expect(release(300, 0, 0)).toBe(-1);
    expect(release(100, 0, 0)).toBe(0);
  });

  it("never steps past the ends", () => {
    const first = { next: 390, previous: 0 };
    const last = { next: 0, previous: 390 };
    expect(release(120, 2, 120, first)).toBe(0);
    expect(release(-120, -2, -120, last)).toBe(0);
    expect(release(-120, 0, -120, last)).toBe(0);
  });
});

describe("resistance", () => {
  it("follows 1:1 inside the room and less with every pixel past an end", () => {
    const first = { next: 390, previous: 0 };
    expect(drawnOffset(-200, first, 390)).toBe(-200);
    const a = drawnOffset(50, first, 390);
    const b = drawnOffset(100, first, 390) - a;
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(50 * 0.55);
    expect(b).toBeLessThan(a);
    expect(drawnOffset(1e6, first, 390)).toBeLessThan(390);
  });

  it("can be caught while stretched without a jump", () => {
    for (const over of [-300, -40, 0, 12, 250]) {
      expect(rubberBandInverse(rubberBand(over, 390), 390)).toBeCloseTo(
        over,
        6,
      );
    }
    const last = { next: 0, previous: 390 };
    for (const drawn of [-90, -5, 0, 200, 420]) {
      const finger = fingerOffset(drawn, last, 390);
      expect(drawnOffset(finger, last, 390)).toBeCloseTo(drawn, 6);
    }
  });
});

describe("stripCentres", () => {
  const sizes = [
    { width: 1920, height: 1080 },
    { width: 1080, height: 1920 },
    { width: 1000, height: 1000 },
    { width: 1080, height: 1920 },
  ];

  it.each([
    [320, 568],
    [390, 844],
    [430, 932],
    [844, 390],
    [1024, 768],
  ])("hides both neighbours at rest and clears the leaver at %ix%i", (w, h) => {
    const centres = stripCentres(sizes, { width: w, height: h }, w);
    expect(centres[0]).toBe(0);

    for (let i = 1; i < sizes.length; i += 1) {
      const pitch = centres[i] - centres[i - 1];
      const a = fitBox(sizes[i - 1].width, sizes[i - 1].height, w, h).width;
      const b = fitBox(sizes[i].width, sizes[i].height, w, h).width;
      // i-1 centred: i starts past the right edge. i centred: i-1 has left.
      expect(w / 2 + pitch - b / 2).toBeGreaterThan(w);
      expect(w / 2 - pitch + a / 2).toBeLessThan(0);
    }
  });

  it("gives no room past either end", () => {
    const centres = stripCentres(sizes, { width: 390, height: 844 }, 390);
    expect(swipeRoom(centres, 0).previous).toBe(0);
    expect(swipeRoom(centres, 3).next).toBe(0);
    expect(swipeRoom(centres, 1).previous).toBe(centres[1]);
  });
});

describe("stripPages", () => {
  const at = (index: number, id = 0): StripPage => ({
    id,
    index,
    place: index,
    kind: "viewer",
  });
  const options = { count: 5, neighbours: true };

  it("mounts only the current item where nothing can swipe", () => {
    expect(stripPages([], at(2), { count: 5, neighbours: false })).toEqual([
      at(2),
    ]);
  });

  it("mounts one neighbour a side, and none past the ends", () => {
    const indexes = (current: number) =>
      stripPages([], at(current), options).map((page) => page.index);
    expect(indexes(2)).toEqual([1, 2, 3]);
    expect(indexes(0)).toEqual([0, 1]);
    expect(indexes(4)).toEqual([3, 4]);
  });

  it("keeps the ids of mounted frames through a commit", () => {
    const before = stripPages([], at(2), options);
    const next = before.find((page) => page.index === 3)!;
    const after = stripPages(before, next, { ...options, leaving: 2 });
    expect(after.map((page) => page.index)).toEqual([2, 3, 4]);
    expect(after.find((page) => page.index === 2)!.id).toBe(0);
    expect(after.find((page) => page.index === 3)!.id).toBe(next.id);
    expect(new Set(after.map((page) => page.id)).size).toBe(3);
  });

  it("keeps the frame that is two back only while it is leaving", () => {
    const pages = stripPages([], at(2), options);
    const moving = stripPages(
      pages,
      { ...at(4, 9) },
      { ...options, leaving: 2 },
    );
    expect(moving.map((page) => page.index)).toEqual([2, 3, 4]);
    expect(
      stripPages(moving, at(4, 9), options).map((page) => page.index),
    ).toEqual([3, 4]);
  });

  it("does not reuse the current frame's id for a neighbour", () => {
    // An arrow step moves the current frame onto what was its neighbour.
    const before = stripPages([], at(2), options);
    const after = stripPages(before, at(3), options);
    expect(after.map((page) => page.index)).toEqual([2, 3, 4]);
    expect(new Set(after.map((page) => page.id)).size).toBe(3);
  });
});

describe("a strip that loops", () => {
  const open = (index: number, count: number, loop = true) =>
    updateStrip(
      openStrip(index, count, { loop }),
      { type: "neighbours", on: true },
      count,
    );
  const swipe = (strip: Strip, by: -1 | 1, count: number) =>
    updateStrip(strip, { type: "commit", by }, count);
  const settle = (strip: Strip, count: number) =>
    updateStrip(strip, { type: "settle" }, count);
  /** Item and place of every mounted frame, left to right. */
  const drawn = (strip: Strip) =>
    strip.pages.map(({ index, place }) => [index, place]);

  it("stands the first item after the last, a place further on", () => {
    let strip = open(2, 3);
    expect(drawn(strip)).toEqual([
      [1, 1],
      [2, 2],
      [0, 3],
    ]);

    const arriving = strip.pages[2].id;
    strip = settle(swipe(strip, 1, 3), 3);
    expect(strip.current).toMatchObject({ id: arriving, index: 0, place: 3 });
    expect(drawn(strip)).toEqual([
      [2, 2],
      [0, 3],
      [1, 4],
    ]);
  });

  it("goes back from the first item to the last", () => {
    const strip = swipe(open(0, 3), -1, 3);
    expect(strip.current).toMatchObject({ index: 2, place: -1 });
    // The first item is still leaving; it is not swapped for another frame.
    expect(strip.pages.find((page) => page.place === 0)!.id).toBe(0);
  });

  it("keeps one step one place apart through a run of swipes round the end", () => {
    let strip = open(24, 26);
    for (let i = 1; i <= 4; i += 1) {
      const before = strip.pages;
      strip = swipe(strip, 1, 26);
      expect(strip.current.place).toBe(24 + i);
      expect(strip.current.index).toBe((24 + i) % 26);
      // The frame that becomes current was already there.
      expect(before.map((page) => page.id)).toContain(strip.current.id);
      expect(strip.pages.length).toBeLessThanOrEqual(4);
      const ids = strip.pages.map((page) => page.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("stands the other one of two items on both sides, as two frames", () => {
    let strip = open(0, 2);
    expect(drawn(strip)).toEqual([
      [1, -1],
      [0, 0],
      [1, 1],
    ]);
    expect(strip.pages[0].id).not.toBe(strip.pages[2].id);

    strip = settle(swipe(strip, 1, 2), 2);
    expect(drawn(strip)).toEqual([
      [0, 0],
      [1, 1],
      [0, 2],
    ]);
  });

  it("does not loop a set of one", () => {
    const strip = open(0, 1);
    expect(strip.pages).toHaveLength(1);
    expect(stripGoesOn(strip, 1, 1)).toBe(false);
    expect(stripGoesOn(strip, -1, 1)).toBe(false);
    expect(swipe(strip, 1, 1)).toBe(strip);
  });

  it("carries on from an arrow step round the end", () => {
    const stepped = updateStrip(open(2, 3), { type: "step", by: 1 }, 3);
    expect(stepped.current).toMatchObject({ index: 0, place: 3 });
    expect(swipe(stepped, -1, 3).current).toMatchObject({ index: 2, place: 2 });
  });

  it("leaves the ends as they were without the option", () => {
    const strip = open(4, 5, false);
    expect(drawn(strip)).toEqual([
      [3, 3],
      [4, 4],
    ]);
    expect(stripGoesOn(strip, 1, 5)).toBe(false);
    expect(swipe(strip, 1, 5)).toBe(strip);
    // The keys wrap there by going back to the item's own place.
    expect(
      updateStrip(strip, { type: "step", by: 1 }, 5).current,
    ).toMatchObject({ index: 0, place: 0 });
  });
});
