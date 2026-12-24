import { describe, expect, it } from "vitest";
import {
  AURORA_SCALE,
  SKY_REF_WIDTH,
  SKY_SCENE_HEIGHT,
  SKY_TILES,
  auroraGrid,
  createStarPool,
  createStarTiles,
  SKY_PERIOD,
  starSceneXs,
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
      expect(w / 2 - sceneOffsetX(w, "center")).toBeCloseTo(
        SKY_REF_WIDTH / 2,
        9,
      );
    }
  });

  it("never reads the window for a star's scene position, and tile 0 is the original pool", () => {
    const pos = () =>
      createStarTiles().map(({ tile, stars }) =>
        stars
          .slice(0, 50)
          .map((s) => [starSceneX(s, tile, 0, false), starSceneY(s)]),
      );

    expect(pos()).toEqual(pos());

    const [star] = createStarPool();

    expect(starSceneX(star, 0, 0, false)).toBeCloseTo(
      star.x * SKY_REF_WIDTH,
      9,
    );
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

  it("draws a star at the same scene x at every width, at every time (pf-5lp.44)", () => {
    const n = starCount(3.5);
    const tiles = createStarTiles();
    const wide = [
      400, 768, 1023, 1279, 1280, 1439, 1440, 1441, 1920, 2559, 2880, 3440,
      3840, 4319, 4320, 4321, 5120, 5760, 7199, 7200, 7680, 8000,
    ];
    const times = [0, 1, 60, 600, 3600, 86400];

    for (const anchor of ["center", "left"] as const) {
      for (const t of times) {
        // Scene x of every visible star copy, per width.
        const seen = (w: number) => {
          const o = sceneOffsetX(w, anchor);
          const out = new Map<string, number[]>();

          for (const { tile, stars } of tiles) {
            stars.slice(0, n).forEach((s, i) => {
              out.set(
                tile + ":" + i,
                starSceneXs(starSceneX(s, tile, t, true), -o, w - o),
              );
            });
          }

          return out;
        };
        const maps = wide.map((w) => ({
          w,
          o: sceneOffsetX(w, anchor),
          m: seen(w),
        }));

        for (let i = 0; i < maps.length; i += 1) {
          for (let j = i + 1; j < maps.length; j += 1) {
            const lo = Math.max(-maps[i].o, -maps[j].o);
            const hi = Math.min(maps[i].w - maps[i].o, maps[j].w - maps[j].o);

            for (const [key, xs] of maps[i].m) {
              const other = maps[j].m.get(key) ?? [];
              const inBoth = (x: number) => x >= lo && x <= hi;

              expect(xs.filter(inBoth)).toEqual(other.filter(inBoth));
            }
          }
        }
      }
    }
  }, 60000);

  it("covers every width with stars in every 480px column, both anchors", () => {
    const n = starCount(3.5);
    const tiles = createStarTiles();

    for (const anchor of ["center", "left"] as const) {
      for (const w of [3840, 5120, 7680]) {
        const o = sceneOffsetX(w, anchor);
        const cols = new Array(Math.ceil(w / 480)).fill(0);

        for (const { tile, stars } of tiles) {
          for (const s of stars.slice(0, n)) {
            for (const x of starSceneXs(
              starSceneX(s, tile, 600, true),
              -o,
              w - o,
            )) {
              cols[Math.min(cols.length - 1, Math.floor((x + o) / 480))] += 1;
            }
          }
        }

        expect(Math.min(...cols)).toBeGreaterThan(20);
      }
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
    expect(starSceneX(star, 0, SKY_PERIOD / speed, true)).toBeCloseTo(x0, 4);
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
