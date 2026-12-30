import { describe, expect, it } from "vitest";
import {
  AURORA_FADE,
  AURORA_FOLDS,
  REST_REACTIVITY,
  SHOOTING_MIN_GAP,
  SKY_PHASE_PRESET,
  SKY_TUNING_DEFAULTS,
  STAR_POOL_SIZE,
  auroraClearV,
  auroraEdgeSoftness,
  auroraFoldAmount,
  auroraFade,
  auroraSheetDensity,
  auroraRayLength,
  edgeSoften,
  createStarPool,
  edgeBlurAt,
  mapBands,
  maskGradient,
  nextShootingGap,
  parsePhase,
  parseSkyTuning,
  resolvePhase,
  starCount,
  twinkle,
  walkAuroraSheet,
  AURORA_BLEND,
  auroraSide,
  auroraRim,
  skyMaskAt,
} from "./cosmic-sky";

describe("phase mapping", () => {
  it("shows stars at night, aurora by day, and 60% of one at the edges", () => {
    expect(SKY_PHASE_PRESET.night).toEqual({ stars: 1, aurora: 0 });
    expect(SKY_PHASE_PRESET.day.stars).toBe(0);
    expect(SKY_PHASE_PRESET.day.aurora).toBeGreaterThan(0);
    expect(SKY_PHASE_PRESET.dusk.stars).toBeGreaterThan(0);
    expect(SKY_PHASE_PRESET.dusk.aurora).toBeGreaterThan(0);
    expect(SKY_PHASE_PRESET.dawn).toEqual({ stars: 0, aurora: 0.6 });
  });

  it("parses unknown phases as day and honours the override", () => {
    expect(parsePhase(undefined)).toBe("day");
    expect(parsePhase("night")).toBe("night");
    expect(resolvePhase("day", "auto")).toBe("day");
    expect(resolvePhase("day", "night")).toBe("night");
  });
});

describe("band mapping", () => {
  const zero = { bass: 0, mid: 0, high: 0, energy: 0 };

  it("is the resting look when every band is 0", () => {
    expect(mapBands(zero, SKY_TUNING_DEFAULTS)).toEqual(REST_REACTIVITY);
  });

  it("routes energy to lift, mid to twinkle and glow, bass to sway", () => {
    const energy = mapBands({ ...zero, energy: 1 }, SKY_TUNING_DEFAULTS);
    const mid = mapBands({ ...zero, mid: 1 }, SKY_TUNING_DEFAULTS);
    const bass = mapBands({ ...zero, bass: 1 }, SKY_TUNING_DEFAULTS);

    expect(energy.lift).toBeGreaterThan(1);
    expect(energy.sway).toBe(1);
    expect(mid.twinkleDepth).toBeGreaterThan(REST_REACTIVITY.twinkleDepth);
    expect(mid.auroraBright).toBeGreaterThan(1);
    expect(bass.sway).toBeGreaterThan(1);
    expect(bass.auroraBright).toBe(1);
  });

  it("applies the gains, so a zero gain switches a band off", () => {
    const off = { ...SKY_TUNING_DEFAULTS, gainBass: 0 };

    expect(mapBands({ ...zero, bass: 1 }, off).sway).toBe(1);
  });

  it("lifts a near-silent high band so it still registers", () => {
    const reacted = mapBands({ ...zero, high: 0.05 }, SKY_TUNING_DEFAULTS);

    expect(reacted.shimmer).toBeCloseTo(0.15);
  });
});

describe("stars", () => {
  it("builds the same pool every time, in three depth layers", () => {
    const pool = createStarPool();

    expect(pool).toHaveLength(STAR_POOL_SIZE);
    expect(createStarPool()).toEqual(pool);
    expect(new Set(pool.map((star) => star.layer))).toEqual(new Set([0, 1, 2]));
  });

  it("keeps every star sparse, tiny and on a 4-9s twinkle", () => {
    for (const star of createStarPool()) {
      expect(star.radius).toBeLessThan(1.3);
      expect(star.baseAlpha).toBeLessThanOrEqual(0.7);
      expect(star.period).toBeGreaterThanOrEqual(4);
      expect(star.period).toBeLessThanOrEqual(9);
    }
  });

  it("counts stars per fixed tile: density only, never the window", () => {
    expect(starCount(1)).toBeGreaterThan(40);
    expect(starCount(1)).toBeLessThan(120);
    expect(starCount(2)).toBeGreaterThan(starCount(1));
    expect(starCount(0)).toBe(0);
    expect(starCount(1e6)).toBe(STAR_POOL_SIZE);
  });

  it("twinkles between full and (1 - depth)", () => {
    const [star] = createStarPool();
    const values = Array.from({ length: 200 }, (_, i) =>
      twinkle(star, i * 0.1, 0.4),
    );

    expect(Math.max(...values)).toBeLessThanOrEqual(1);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0.6 - 1e-9);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.3);
  });

  it("spaces shooting stars at least 40s apart", () => {
    expect(nextShootingGap(() => 0)).toBe(SHOOTING_MIN_GAP);
    expect(nextShootingGap(() => 0.99)).toBeGreaterThan(SHOOTING_MIN_GAP);
  });
});

describe("edge blur compensation", () => {
  const edge = { height: 400, max: 32 };

  it("follows the edge blur: full at the top edge, none past the band", () => {
    expect(edgeBlurAt(0, edge)).toBe(32);
    expect(edgeBlurAt(200, edge)).toBeCloseTo(8);
    expect(edgeBlurAt(400, edge)).toBe(0);
    expect(edgeBlurAt(500, edge)).toBe(0);
    expect(edgeBlurAt(0, { height: 0, max: 8 })).toBe(0);
  });

  it("only lightly eases stars toward the very top edge", () => {
    expect(edgeSoften(0, 32)).toEqual({ alpha: 1, soften: 0 });
    expect(edgeSoften(32, 32).alpha).toBeCloseTo(0.7);
    expect(edgeSoften(32, 32).soften).toBeLessThanOrEqual(0.5);
    expect(edgeSoften(5, 0)).toEqual({ alpha: 1, soften: 0 });
  });
});

describe("aurora fade", () => {
  // Both curtains' rest shapes, plus one short and low, one tall and high.
  const shapes = [
    { hem: 0.62, reach: 0.32 },
    { hem: 0.42, reach: 0.3 },
    { hem: 0.8, reach: 0.05 },
    { hem: 0.2, reach: 0.6 },
  ];
  const at = (i: number) => i / 500;

  it("is full at the lower edge and fully clear at the clear line and above", () => {
    expect(AURORA_FADE.clearAt).toBeGreaterThanOrEqual(0);

    for (const shape of shapes) {
      const clear = auroraClearV(shape);

      expect(auroraFade(1, shape)).toBe(1);
      expect(auroraFade(clear, shape)).toBe(0);
      expect(auroraFade(clear / 2, shape)).toBe(0);
      expect(auroraFade(0, shape)).toBe(0);
    }
  });

  it("only ever thins upward, with no step and no line where it ends", () => {
    for (const shape of shapes) {
      const clear = auroraClearV(shape);

      for (let i = 1; i <= 500; i += 1) {
        const change = auroraFade(at(i), shape) - auroraFade(at(i - 1), shape);

        expect(change).toBeGreaterThanOrEqual(0);
        // Smoothstep's steepest slope is 1.5 over the fading part.
        expect(change).toBeLessThan(
          (1.6 * AURORA_FADE.curve) / 500 / (1 - clear),
        );
      }

      // It leaves zero with almost no slope: 5% up the fade is still under 1%.
      expect(auroraFade(clear + 0.05 * (1 - clear), shape)).toBeLessThan(0.01);
    }
  });
});

describe("aurora in the sky", () => {
  it("follows the left glow, then the right one, without a jump", () => {
    expect(auroraSide(-0.2)).toBe(0);
    expect(auroraSide(0)).toBe(0);
    expect(auroraSide(0.5)).toBeCloseTo(0.5);
    expect(auroraSide(1)).toBe(1);

    for (let u = 0; u < 1; u += 0.01) {
      const step = auroraSide(u + 0.01) - auroraSide(u);

      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThan(0.03);
    }
  });

  it("lights only the lower edge", () => {
    expect(auroraRim(0)).toBe(0);
    expect(auroraRim(AURORA_BLEND.rim.from)).toBe(0);
    expect(auroraRim(1)).toBeCloseTo(AURORA_BLEND.rim.white);
  });

  it("reads the mask the layer is painted with", () => {
    expect(skyMaskAt(0)).toBe(1);
    expect(skyMaskAt(0.2)).toBe(1);
    expect(skyMaskAt(1)).toBe(0);
    expect(maskGradient()).toContain(`${skyMaskAt(0.6).toFixed(3)}) 60%`);
  });
});

describe("aurora ray length", () => {
  const shape = { hem: 0.42, reach: 0.3 };

  it("has dissolved by the scene top wherever the sway puts the lower edge", () => {
    for (const edge of [30, 60, 110, 189, 260, 350]) {
      for (const swell of [0.7, 1, 1.36]) {
        const top = 1 - edge / auroraRayLength(edge, shape, swell);

        expect(top).toBeGreaterThan(0);
        expect(auroraFade(top, shape)).toBeLessThan(0.005);
      }
    }
  });

  it("is hem + reach at rest, the length the aurora always had", () => {
    expect(auroraRayLength(shape.hem, shape, 0)).toBeCloseTo(0.72, 9);
  });
});

describe("aurora folds", () => {
  const seeds = [0.6, 3.1];
  const { limit } = AURORA_FOLDS;
  type Layer = {
    s: number;
    light: number;
    density: number;
    edge: number;
    drop: number;
  };
  const walk = (seed: number, t: number, first: number, cols: number) => {
    const columns: Layer[][] = Array.from({ length: cols }, () => []);

    walkAuroraSheet(
      seed,
      t,
      { first, cols },
      (_, depth) => depth,
      (column, s, light, density, edge, drop) =>
        columns[column].push({ s, light, density, edge, drop }),
    );

    return columns;
  };
  const total = (layers: Layer[]) =>
    layers.reduce((sum, { light }) => sum + light, 0);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

  it("leaves no column bare: faint stretches, and folds several times brighter", () => {
    for (const seed of seeds) {
      for (const t of [0, 11, 47.3, 600]) {
        const lights = walk(seed, t, -2000, 4000).map(total);

        expect(Math.min(...lights)).toBeGreaterThan(0.2);
        expect(Math.max(...lights)).toBeGreaterThan(8 * Math.min(...lights));
        expect(sum(lights) / lights.length).toBeGreaterThan(0.75);
        expect(sum(lights) / lights.length).toBeLessThan(1.1);
      }
    }
  });

  it("doubles back in uneven places: three layers in the folds, one between", () => {
    const columns = walk(seeds[0], 11, -2000, 4000);
    const folded = columns.map((layers) => layers.length >= 3);
    const starts = folded.flatMap((on, i) => (on && !folded[i - 1] ? [i] : []));
    const gaps = starts.slice(1).map((x, i) => x - starts[i]);
    const mean = sum(gaps) / gaps.length;
    const deviation = Math.sqrt(
      sum(gaps.map((gap) => (gap - mean) ** 2)) / gaps.length,
    );

    expect(starts.length).toBeGreaterThan(10);
    expect(deviation / mean).toBeGreaterThan(0.2);
    expect(
      columns.filter((layers) => layers.length === 1).length,
    ).toBeGreaterThan(columns.length / 2);
  });

  it("hangs smooth in some stretches and folds in others, about half and half", () => {
    const flat = auroraSheetDensity(1);

    for (const seed of seeds) {
      const shares = [0, 40, 95, 170, 260, 375].map((t) => {
        const lights = walk(seed, t, -4000, 8000).map(total);
        // Blocks of 180 scene px: a fold anywhere in one, or flat all through.
        const blocks = Array.from({ length: 133 }, (_, i) =>
          lights.slice(i * 60, i * 60 + 60),
        );
        const share = (test: (block: number[]) => boolean) =>
          blocks.filter(test).length / blocks.length;

        return {
          folded: share((block) => Math.max(...block) > flat * 1.6),
          calm: share((block) =>
            block.every((light) => Math.abs(light / flat - 1) < 0.35),
          ),
        };
      });

      for (const { folded, calm } of shares) {
        expect(folded).toBeGreaterThan(0.2);
        expect(folded).toBeLessThan(0.6);
        expect(calm).toBeGreaterThan(0.2);
      }
    }
  });

  it("is one model: no bend is the flat sheet, and the bend eases between", () => {
    expect(auroraFoldAmount(-9)).toBe(0);
    expect(auroraFoldAmount(9)).toBe(1);
    expect(auroraFoldAmount(0)).toBeCloseTo(AURORA_FOLDS.mix.amount, 9);

    for (let wave = -2.4; wave < 2.4; wave += 0.01) {
      const step = auroraFoldAmount(wave + 0.01) - auroraFoldAmount(wave);

      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThan(0.012);
    }
  });

  it("shows both states in the still frame of reduced motion, on a phone too", () => {
    const flat = auroraSheetDensity(1);

    for (const [first, cols] of [
      [0, 480],
      [171, 138],
    ]) {
      const lights = seeds.flatMap((seed) =>
        walk(seed, 11, first, cols).map(total),
      );

      expect(lights.some((light) => light > flat * 1.6)).toBe(true);
      expect(
        lights.filter((light) => Math.abs(light / flat - 1) < 0.15).length,
      ).toBeGreaterThan(cols / 4);
    }
  });

  it("is a fixed scene: another crop sees the same layers in the same place", () => {
    const wide = walk(seeds[0], 23.7, -80, 640);
    const phone = walk(seeds[0], 23.7, 171, 138);

    phone.forEach((layers, i) => {
      const same = wide[i + 251];

      expect(layers.length).toBe(same.length);
      expect(total(layers)).toBeCloseTo(total(same), 6);
    });
  });

  it("never pops or flickers while folds are born, merge and cross the raster", () => {
    for (const seed of seeds) {
      let before = walk(seed, 0, 0, 480).map(total);

      for (let t = 0.03; t < 60; t += 0.03) {
        const now = walk(seed, t, 0, 480).map(total);
        const step = Math.max(...now.map((v, i) => Math.abs(v - before[i])));

        expect(step).toBeLessThan(0.75);
        expect(Math.abs(sum(now) - sum(before)) / 480).toBeLessThan(0.005);
        before = now;
      }
    }
  });

  it("keeps both sides of a turn apart, so they never split in one frame", () => {
    for (const seed of seeds) {
      for (let t = 0; t < 60; t += 0.5) {
        for (const layers of walk(seed, t, 0, 480)) {
          // One pass can cover a column once, never twice.
          for (const { light, density } of layers) {
            expect(light / density).toBeLessThanOrEqual(1 + 1e-9);
          }
        }
      }
    }
  });

  it("brightens as the sheet turns edge-on, but never past the limit", () => {
    expect(auroraSheetDensity(0)).toBeCloseTo(limit, 9);
    expect(auroraSheetDensity(3)).toBeCloseTo(1 / 3, 1);
    expect(auroraSheetDensity(0.5)).toBeGreaterThan(auroraSheetDensity(1));
  });

  it("ends crisply in a fold, softly between, and ramps where the edge is steep", () => {
    const { crisp, soft, crispAt } = AURORA_FOLDS.edge;

    expect(auroraEdgeSoftness(0.3, 0)).toBe(soft);
    expect(auroraEdgeSoftness(1, 0)).toBe(soft);
    expect(auroraEdgeSoftness(crispAt, 0)).toBe(crisp);
    expect(auroraEdgeSoftness(9, 0)).toBe(crisp);
    expect(auroraEdgeSoftness(9, 12)).toBeCloseTo(crisp + 12, 9);
  });
});

describe("settings", () => {
  it("falls back to defaults on bad storage and clamps numbers", () => {
    expect(parseSkyTuning(null)).toEqual(SKY_TUNING_DEFAULTS);
    expect(parseSkyTuning("nope")).toEqual(SKY_TUNING_DEFAULTS);

    const parsed = parseSkyTuning(
      JSON.stringify({ starDensity: 99, phaseOverride: "dusk", gainMid: "x" }),
    );

    expect(parsed.starDensity).toBe(8);
    expect(parsed.phaseOverride).toBe("dusk");
    expect(parsed.gainMid).toBe(SKY_TUNING_DEFAULTS.gainMid);
  });

  it("builds an eased top-to-bottom mask that ends fully clear", () => {
    const mask = maskGradient();

    expect(mask).toContain("rgba(0,0,0,1.000) 0%");
    expect(mask).toContain("rgba(0,0,0,0.000) 100%");
  });
});
