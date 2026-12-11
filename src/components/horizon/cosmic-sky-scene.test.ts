import { describe, expect, it } from "vitest";
import {
  AURORA_SCALE,
  SKY_REF_WIDTH,
  SKY_SCENE_HEIGHT,
  SKY_TILES,
  auroraGrid,
  createStarPool,
  createStarTiles,
  skyTiles,
  parseSkyAnchor,
  sceneOffsetX,
  starCount,
  starSceneX,
  starSceneY,
  wrapDelta,
} from "./cosmic-sky";

/** The sky is a fixed scene the window crops (pf-5lp.42). */
describe("sky scene", () => {
  const widths = [768, 1023, 1024, 1279, 1280, 1440, 1920, 2560, 3440, 3840];

  it("is 1440x450 at the reference, where both anchors have offset 0", () => {
    expect(SKY_SCENE_HEIGHT).toBe(450);
    expect(sceneOffsetX(SKY_REF_WIDTH, "center")).toBe(0);
    expect(sceneOffsetX(SKY_REF_WIDTH, "left")).toBe(0);
    expect(parseSkyAnchor("left")).toBe("left");
    expect(parseSkyAnchor("nope")).toBe("center");
    expect(parseSkyAnchor(undefined)).toBe("center");
  });

  it("keeps the scene's middle under the window's middle when centred", () => {
    for (const w of widths) {
      expect(w / 2 - sceneOffsetX(w, "center")).toBeCloseTo(SKY_REF_WIDTH / 2, 9);
    }
  });

  it("never reads the window for a star's scene position, and tile 0 is the original pool", () => {
    const pos = () =>
      createStarTiles().map(({ tile, stars }) =>
        stars.slice(0, 50).map((s) => [starSceneX(s, tile, 0, false), starSceneY(s)]),
      );

    expect(pos()).toEqual(pos());

    const [star] = createStarPool();

    expect(starSceneX(star, 0, 0, false)).toBeCloseTo(star.x * SKY_REF_WIDTH, 9);
    expect(starSceneY(star)).toBeCloseTo(star.y * SKY_SCENE_HEIGHT, 9);
  });

  it("covers 3840 with either anchor", () => {
    const min = SKY_TILES[0] * SKY_REF_WIDTH;
    const max = (SKY_TILES[SKY_TILES.length - 1] + 1) * SKY_REF_WIDTH;

    // Centre: the window shows scene -offset .. width - offset.
    expect(min).toBeLessThanOrEqual(-sceneOffsetX(3840, "center"));
    expect(max).toBeGreaterThanOrEqual(3840 - sceneOffsetX(3840, "center"));
    // Left: scene 0 .. 3840.
    expect(max).toBeGreaterThanOrEqual(3840);
  });

  it("covers any width with either anchor, and keeps the base tiles' stars", () => {
    for (const anchor of ["center", "left"] as const) {
      for (const w of [3840, 5120, 7680]) {
        const tiles = skyTiles(w, anchor);
        const offset = sceneOffsetX(w, anchor);

        // Contiguous, and the covered scene range holds the visible one.
        tiles.forEach((t, i) => expect(t).toBe(tiles[0] + i));
        expect(tiles[0] * SKY_REF_WIDTH).toBeLessThanOrEqual(-offset);
        expect((tiles[tiles.length - 1] + 1) * SKY_REF_WIDTH).toBeGreaterThanOrEqual(
          w - offset,
        );
        // At least the base tiles, so the 1440 reference sky is unchanged.
        for (const base of SKY_TILES) expect(tiles).toContain(base);
      }
    }

    const wide = createStarTiles(undefined, skyTiles(7680, "center"));

    for (const { tile, stars } of createStarTiles()) {
      expect(wide.find((t) => t.tile === tile)?.stars).toEqual(stars);
    }
  });

  it("puts the same number of stars in every tile (constant density per area)", () => {
    const n = starCount(3.5);
    const perTile = createStarTiles().map(
      ({ tile, stars }) =>
        stars.slice(0, n).filter((s) => {
          const x = starSceneX(s, tile, 0, false);

          return x >= tile * SKY_REF_WIDTH && x < (tile + 1) * SKY_REF_WIDTH;
        }).length,
    );

    expect(new Set(perTile)).toEqual(new Set([n]));
  });

  it("uses different stars in different tiles", () => {
    const [a, b] = createStarTiles();

    expect(a.stars[0].x).not.toBe(b.stars[0].x);
  });

  it("drifts at the reference speed in scene space and laps far off screen", () => {
    const [star] = createStarPool();
    const speed = 1.8 * [0.2, 0.5, 1][star.layer];
    const x0 = starSceneX(star, 0, 0, true);

    expect(starSceneX(star, 0, 100, true) - x0).toBeCloseTo(100 * speed, 6);
    expect(starSceneX(star, 0, (SKY_TILES.length * SKY_REF_WIDTH) / speed, true)).toBeCloseTo(x0, 4);
  });

  it("builds aurora columns on a scene grid that covers the window", () => {
    for (const anchor of ["center", "left"] as const) {
      for (const w of widths) {
        const g = auroraGrid(w, anchor);
        const offset = sceneOffsetX(w, anchor);

        expect(g.left).toBeLessThanOrEqual(0);
        expect(g.left).toBeGreaterThan(-AURORA_SCALE);
        // Column i is at scene x (first + i) * 3 and window x left + i * 3.
        expect(g.left - g.first * AURORA_SCALE).toBeCloseTo(offset, 9);
        expect(g.left + g.cols * AURORA_SCALE).toBeGreaterThanOrEqual(w);
      }
    }

    expect(auroraGrid(SKY_REF_WIDTH, "center")).toEqual({
      first: 0,
      cols: 480,
      left: 0,
    });
  });

  it("repeats the pulse in space so any width sees one", () => {
    expect(wrapDelta(0.2, 0.2, 1.8)).toBeCloseTo(0, 9);
    expect(wrapDelta(0.2, 0.2 + 1.8, 1.8)).toBeCloseTo(0, 9);
    expect(Math.abs(wrapDelta(0, 1.4, 1.8))).toBeCloseTo(0.4, 9);
  });
});
