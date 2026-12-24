import { afterEach, describe, expect, it } from "vitest";
import {
  canvasReturnsAt,
  readCanvasReturn,
  resetCanvasReturn,
  returnOpenTile,
  returnScroll,
  saveCanvasReturn,
  type ReturnGrid,
} from "./return-memory";
import { wrapCoordinate } from "./wrap";

const SIZE = { box: "1000x800@1000x800", width: 1000, height: 800 };

/** A 6x4 grid laid out as the canvas does it: centred, one key per cell. */
function grid(layoutKey: string, pitch: number, keys?: string[]): ReturnGrid {
  const cols = 6;
  const rows = 4;

  return {
    layoutKey,
    pitchX: pitch,
    pitchY: pitch * 1.5,
    halfX: (cols * pitch) / 2,
    halfY: (rows * pitch * 1.5) / 2,
    tiles: Array.from({ length: cols * rows }, (_, i) => ({
      key: keys?.[i] ?? `k${i}`,
      baseX: ((i % cols) - (cols - 1) / 2) * pitch,
      baseY: (Math.floor(i / cols) - (rows - 1) / 2) * pitch * 1.5,
    })),
  };
}

/** Where the anchor tile sits from the view centre, in cells. */
function offset(on: ReturnGrid, key: string, scroll: { x: number; y: number }) {
  const tile = on.tiles.find((each) => each.key === key)!;

  return [
    wrapCoordinate(tile.baseX + scroll.x, on.halfX) / on.pitchX,
    wrapCoordinate(tile.baseY + scroll.y, on.halfY) / on.pitchY,
  ];
}

describe("canvas return memory", () => {
  afterEach(resetCanvasReturn);

  const posters = new Map<string, HTMLImageElement>();

  it("is empty until the canvas has been left", () => {
    expect(readCanvasReturn()).toBeNull();
  });

  it("says the canvas route is drawn already only after a visit", () => {
    expect(canvasReturnsAt("/work/work-playground")).toBe(false);
    saveCanvasReturn(SIZE, grid("a", 200), { x: 0, y: 0 }, posters);

    expect(canvasReturnsAt("/work/work-playground")).toBe(true);
    expect(canvasReturnsAt("/work/cellixir")).toBe(false);
  });

  it("returns the exact scroll to the same layout, far past a wrap", () => {
    const scroll = { x: -1234.5, y: 987.25 };
    saveCanvasReturn(SIZE, grid("a", 200), scroll, posters);
    scroll.x = 0; // the saved copy does not follow the live pan

    expect(returnScroll(readCanvasReturn()!, grid("a", 200))).toEqual({
      x: -1234.5,
      y: 987.25,
    });
  });

  it("keeps the centre tile and its offset when the layout changes", () => {
    const before = grid("a", 200);
    saveCanvasReturn(SIZE, before, { x: -730, y: 410 }, posters);
    const saved = readCanvasReturn()!;
    const { key, dx, dy } = saved.anchor!;
    const after = grid("b", 130);
    const [x, y] = offset(after, key, returnScroll(saved, after));

    expect(x).toBeCloseTo(dx);
    expect(y).toBeCloseTo(dy);
  });

  it("falls back to the same offset in cells when the tile is gone", () => {
    saveCanvasReturn(SIZE, grid("a", 200), { x: -300, y: 150 }, posters);
    const changed = grid("b", 100, Array(24).fill("new"));

    expect(returnScroll(readCanvasReturn()!, changed)).toEqual({
      x: -150,
      y: 75,
    });
  });

  it("remembers a work left open, and forgets it once it was closed", () => {
    const open = { key: "k3", slide: false, tile: { x: 0, y: 0 } };
    saveCanvasReturn(SIZE, grid("a", 200), { x: 0, y: 0 }, posters, open);
    expect(readCanvasReturn()!.open).toEqual(open);

    saveCanvasReturn(SIZE, grid("a", 200), { x: 0, y: 0 }, posters);
    expect(readCanvasReturn()!.open).toBeNull();
  });

  it("reopens the same copy of a repeated tile, else the nearest one", () => {
    const keys = Array.from({ length: 24 }, (_, i) =>
      i === 0 || i === 14 ? "twice" : `k${i}`,
    );
    const before = grid("a", 200, keys);
    const { baseX: x, baseY: y } = before.tiles[0];
    saveCanvasReturn(SIZE, before, { x: 0, y: 0 }, posters, {
      key: "twice",
      slide: false,
      tile: { x, y },
    });
    const saved = readCanvasReturn()!;
    // Copy 14 is by the centre; the one that was open still wins.
    expect(returnOpenTile(saved, before, { x: 0, y: 0 })).toBe(0);
    // Another layout has no such copy: the one near the centre.
    expect(returnOpenTile(saved, grid("b", 130, keys), { x: 0, y: 0 })).toBe(
      14,
    );
    expect(returnOpenTile(saved, grid("b", 130), { x: 0, y: 0 })).toBeNull();
  });
});
