/**
 * Pure logic for the cosmic sky: the top-half layer that shows faint stars at
 * night and a pale aurora by day while the horizon is listening.
 *
 * Everything here is deterministic and DOM-free so the phase mapping, the band
 * mapping and the star pool can be unit tested. The canvas lives in
 * cosmic-sky.tsx.
 */

export type SkyPhase = "day" | "dawn" | "dusk" | "night";
export type SkyPhaseOverride = SkyPhase | "auto";

export const SKY_PHASES: readonly SkyPhase[] = ["day", "dawn", "dusk", "night"];

export type SkyStrengths = {
  stars: number;
  aurora: number;
  /** Extra star brightness for a light sky; 1 when omitted. */
  starGain?: number;
  /** How far the aurora tokens are washed toward white, 0..1; the layer default when omitted. */
  wash?: number;
  /** Interpolate the aurora colours in OKLab, so a warm-to-cool blend never turns grey. */
  lab?: boolean;
};

/**
 * How strong each layer is per phase. Night is stars, day is aurora; dusk
 * borrows the stars and dawn borrows the aurora at about 60%. Edit this to
 * change the mix.
 */
export const SKY_PHASE_PRESET: Record<SkyPhase, SkyStrengths> = {
  night: { stars: 1, aurora: 0 },
  dusk: { stars: 0.9, aurora: 0.58, starGain: 1.8, wash: 0, lab: true },
  dawn: { stars: 0, aurora: 0.6 },
  day: { stars: 0, aurora: 0.75, wash: 0.58 },
};

export function parsePhase(value: string | null | undefined): SkyPhase {
  return value === "night" ||
    value === "dusk" ||
    value === "dawn" ||
    value === "day"
    ? value
    : "day";
}

export function resolvePhase(
  documentPhase: SkyPhase,
  override: SkyPhaseOverride,
): SkyPhase {
  return override === "auto" ? documentPhase : override;
}

/** Everything the panel can change; all plain numbers so sliders drive them. */
export type SkyTuning = {
  /** Multiplier on the star count (1 = about one star per 9000 px2). */
  starDensity: number;
  /** Multiplier on star alpha. */
  starBrightness: number;
  /** Multiplier on aurora alpha. */
  auroraOpacity: number;
  /** Multiplier on the dawn aurora strength (default 3). */
  dawnAuroraGain: number;
  /** Multiplier on the midday (day phase) aurora strength (default 3). */
  dayAuroraGain: number;
  /** Multiplier on aurora sway / fold speed. */
  auroraSpeed: number;
  /** Aurora blur next to the bright hem, in CSS px. */
  blurMin: number;
  /** Aurora blur at the top of the curtain, in CSS px. */
  blurMax: number;
  /** Exponent on the hem-to-top blur ramp; above 1 holds the blur back near the hem. */
  blurCurve: number;
  gainBass: number;
  gainMid: number;
  gainHigh: number;
  gainEnergy: number;
  phaseOverride: SkyPhaseOverride;
};

export const SKY_TUNING_DEFAULTS: SkyTuning = {
  starDensity: 3.5,
  starBrightness: 1,
  auroraOpacity: 1,
  dawnAuroraGain: 3,
  dayAuroraGain: 3,
  auroraSpeed: 1,
  blurMin: 1,
  blurMax: 28,
  blurCurve: 1.4,
  gainBass: 1,
  gainMid: 1,
  // The drone track barely reaches the high band, so lift it.
  gainHigh: 3,
  gainEnergy: 1,
  phaseOverride: "auto",
};

export const SKY_TUNING_RANGES = {
  starDensity: { min: 0, max: 8, step: 0.1 },
  starBrightness: { min: 0, max: 2, step: 0.05 },
  auroraOpacity: { min: 0, max: 2, step: 0.05 },
  dawnAuroraGain: { min: 0.5, max: 3, step: 0.05 },
  dayAuroraGain: { min: 0.5, max: 3, step: 0.05 },
  auroraSpeed: { min: 0.25, max: 2.5, step: 0.05 },
  blurMin: { min: 0, max: 24, step: 0.5 },
  blurMax: { min: 0, max: 80, step: 1 },
  blurCurve: { min: 0.4, max: 3, step: 0.05 },
  gainBass: { min: 0, max: 3, step: 0.05 },
  gainMid: { min: 0, max: 3, step: 0.05 },
  gainHigh: { min: 0, max: 6, step: 0.1 },
  gainEnergy: { min: 0, max: 3, step: 0.05 },
} as const;

export type SkyNumericKey = keyof typeof SKY_TUNING_RANGES;

export const SKY_NUMERIC_KEYS = Object.keys(
  SKY_TUNING_RANGES,
) as SkyNumericKey[];

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Read a persisted tuning; unknown or malformed fields fall back to defaults. */
export function parseSkyTuning(raw: string | null): SkyTuning {
  const tuning = { ...SKY_TUNING_DEFAULTS };

  if (!raw) return tuning;

  try {
    const parsed: unknown = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return tuning;
    }

    const record = parsed as Record<string, unknown>;

    for (const key of SKY_NUMERIC_KEYS) {
      const value = Number(record[key]);
      const range = SKY_TUNING_RANGES[key];

      if (record[key] !== undefined && Number.isFinite(value)) {
        tuning[key] = clamp(value, range.min, range.max);
      }
    }

    const phase = record.phaseOverride;

    if (
      phase === "auto" ||
      (SKY_PHASES as readonly unknown[]).includes(phase)
    ) {
      tuning.phaseOverride = phase as SkyPhaseOverride;
    }
  } catch {
    // Fall through to defaults.
  }

  return tuning;
}

export type SkyBands = {
  bass: number;
  mid: number;
  high: number;
  energy: number;
};

export type SkyReactivity = {
  /** Overall brightness multiplier, about 1..1.3. */
  lift: number;
  /** Star twinkle depth, 0..1. */
  twinkleDepth: number;
  /** Aurora brightness multiplier. */
  auroraBright: number;
  /** Aurora sway amplitude multiplier. */
  sway: number;
  /** Extra fine shimmer, 0..1. */
  shimmer: number;
};

export const TWINKLE_DEPTH_REST = 0.4;

/**
 * Map the smoothed bands onto the sky. All zeros give the resting values, so
 * the time-driven motion is the whole picture when nothing is playing and the
 * audio is only ever a light layer on top.
 */
export function mapBands(bands: SkyBands, tuning: SkyTuning): SkyReactivity {
  const bass = clamp(bands.bass * tuning.gainBass, 0, 1.5);
  const mid = clamp(bands.mid * tuning.gainMid, 0, 1.5);
  const high = clamp(bands.high * tuning.gainHigh, 0, 1);
  const energy = clamp(bands.energy * tuning.gainEnergy, 0, 1.5);

  return {
    lift: 1 + energy * 0.22,
    twinkleDepth: clamp(TWINKLE_DEPTH_REST + mid * 0.3 + high * 0.15, 0, 0.95),
    auroraBright: 1 + mid * 0.4,
    sway: 1 + bass * 0.7,
    shimmer: high,
  };
}

/**
 * Seconds the curtain takes to follow the bass. The band itself lands beats in
 * 60ms and turns on a dime, which made a crisp lower edge twitch up and down
 * between frames (pf-5lp.78); a hanging sheet has weight.
 */
export const AURORA_SWAY_EASE_S = 0.25;

export const REST_REACTIVITY: SkyReactivity = {
  lift: 1,
  twinkleDepth: TWINKLE_DEPTH_REST,
  auroraBright: 1,
  sway: 1,
  shimmer: 0,
};

export type Star = {
  /** 0..1 across one scene tile (1440 x 450 px); never a fraction of the window. */
  x: number;
  y: number;
  /** 0 far, 1 mid, 2 near. */
  layer: 0 | 1 | 2;
  /** CSS px radius. */
  radius: number;
  baseAlpha: number;
  period: number;
  phase: number;
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;

  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;

    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Largest pool; the live count takes the first N, so density changes fade stars in and out. */
export const STAR_POOL_SIZE = 1400;
/** One star per this many CSS px2 at density 1. */
export const STAR_AREA_PER_STAR = 9000;

/** Far layer is the most numerous and dimmest; near is rare and a touch larger. */
const LAYERS = [
  { share: 0.55, radius: [0.45, 0.65], alpha: [0.22, 0.4], drift: 0.2 },
  { share: 0.33, radius: [0.6, 0.85], alpha: [0.3, 0.55], drift: 0.5 },
  { share: 0.12, radius: [0.85, 1.15], alpha: [0.4, 0.7], drift: 1 },
] as const;

/** Fraction of the layer width per second at drift 1: a full lap in ~13 min. */
export const STAR_DRIFT_PER_SECOND = 1 / 800;

export function layerDrift(layer: 0 | 1 | 2): number {
  return LAYERS[layer].drift;
}

export function createStarPool(seed = 20251127): Star[] {
  const random = mulberry32(seed);
  const stars: Star[] = [];

  for (let i = 0; i < STAR_POOL_SIZE; i += 1) {
    const roll = random();
    const layer: 0 | 1 | 2 =
      roll < LAYERS[0].share
        ? 0
        : roll < LAYERS[0].share + LAYERS[1].share
          ? 1
          : 2;
    const spec = LAYERS[layer];
    const lerp = (range: readonly [number, number]) =>
      range[0] + (range[1] - range[0]) * random();

    stars.push({
      x: random(),
      y: random(),
      layer,
      radius: lerp(spec.radius),
      baseAlpha: lerp(spec.alpha),
      period: 4 + random() * 5,
      phase: random() * Math.PI * 2,
    });
  }

  return stars;
}

/**
 * The sky is a fixed scene that the window crops (pf-5lp.42). Nothing in it is
 * a fraction of the window: stars, aurora, shooting stars and the layer's own
 * height are all in scene px, so a resize only changes how much of it shows.
 *
 * Scene space has its origin at the left edge of a reference-width window, y
 * down from the top of the viewport. The reference is the 1440x900 look the
 * sky was composed at (the layer was 50vh = 450px tall there).
 */
export const SKY_REF_WIDTH = 1440;
export const SKY_REF_HEIGHT = 900;
/** Scene height in px: the layer was 50vh at the reference, and no longer scales. */
export const SKY_SCENE_HEIGHT = SKY_REF_HEIGHT / 2;

/**
 * Where the scene sits in the window. "center" keeps the scene's middle under
 * the window's middle, so a drag crops (or reveals) both sides equally; "left"
 * pins the scene's left edge to the window's (dev compare: ?skyAnchor=left).
 */
export type SkyAnchor = "center" | "left";

export function parseSkyAnchor(value: string | null | undefined): SkyAnchor {
  return value === "left" ? "left" : "center";
}

/** The window x (px) of scene x = 0. Equal to 0 at the reference width for both anchors. */
export function sceneOffsetX(windowWidth: number, anchor: SkyAnchor): number {
  return anchor === "left" ? 0 : (windowWidth - SKY_REF_WIDTH) / 2;
}

/**
 * Stars are generated in tiles of the reference width, tile k covering scene x
 * k*1440 .. (k+1)*1440. Tile 0 uses the original seed, so the reference window
 * shows the same stars the sky always had; the others add the same density to
 * either side. A tile's stars come from its own seed.
 *
 * The tile set is fixed: -1..2, a periodic sky of `SKY_PERIOD` (5760 px). A
 * star's position, drift and wrap depend only on its seed and the time, never
 * on the window (pf-5lp.44). The window only decides which copies of the
 * periodic sky are drawn (`starSceneXs`), so a resize cannot move a star.
 */
export const SKY_TILES: readonly number[] = [-1, 0, 1, 2];
export const SKY_SEED = 20251127;
const SKY_TILE_SEED_STEP = 7919;
/** Scene px after which the star field repeats; the drift wraps within one period. */
export const SKY_PERIOD = SKY_TILES.length * SKY_REF_WIDTH;

export function createStarTiles(
  seed = SKY_SEED,
  tiles: readonly number[] = SKY_TILES,
): ReadonlyArray<{ tile: number; stars: Star[] }> {
  return tiles.map((tile) => ({
    tile,
    stars: createStarPool(seed + tile * SKY_TILE_SEED_STEP),
  }));
}

/**
 * Stars per tile. A tile is a fixed area, so the count depends on density
 * only, never on the window: density per area is constant and the stars a
 * bigger window reveals are the ones a smaller one had cropped.
 */
export function starCount(density: number): number {
  const raw =
    ((SKY_REF_WIDTH * SKY_SCENE_HEIGHT) / STAR_AREA_PER_STAR) * density;

  return clamp(Math.round(raw), 0, STAR_POOL_SIZE);
}

/**
 * Scene x of a star at time t, inside the fixed period [-1440, 4320). Drift is
 * a scene-space scroll wrapped within that period. Reads only the star, its
 * tile and the time.
 */
export function starSceneX(
  star: Star,
  tile: number,
  t: number,
  drift: boolean,
): number {
  const min = SKY_TILES[0] * SKY_REF_WIDTH;
  const x =
    (tile + star.x) * SKY_REF_WIDTH +
    (drift
      ? t * STAR_DRIFT_PER_SECOND * SKY_REF_WIDTH * layerDrift(star.layer)
      : 0);

  return ((((x - min) % SKY_PERIOD) + SKY_PERIOD) % SKY_PERIOD) + min;
}

/**
 * Every scene x of a star (its copies, one period apart) inside the scene range
 * [from, to]. Width only changes `from` and `to`, never where a copy is, so a
 * star visible at two widths is at the same scene x in both.
 */
export function starSceneXs(x: number, from: number, to: number): number[] {
  const xs: number[] = [];

  for (
    let m = Math.ceil((from - x) / SKY_PERIOD);
    x + m * SKY_PERIOD <= to;
    m += 1
  ) {
    xs.push(x + m * SKY_PERIOD);
  }

  return xs;
}

export function starSceneY(star: Star): number {
  return star.y * SKY_SCENE_HEIGHT;
}

/** The aurora is rasterised at one fixed scale: 3 scene px per raster column. */
export const AURORA_SCALE = 3;

export type AuroraGrid = {
  /** First raster column, as a scene-grid index (scene x = (first + i) * AURORA_SCALE). */
  first: number;
  /** Columns to draw. */
  cols: number;
  /** Window x of the canvas's left edge, in (-AURORA_SCALE, 0]. */
  left: number;
};

/**
 * The raster columns the window needs. Columns sit on a scene grid, not a
 * window grid, so sliding the scene is a pure translation of the canvas.
 */
export function auroraGrid(windowWidth: number, anchor: SkyAnchor): AuroraGrid {
  const offset = sceneOffsetX(windowWidth, anchor);
  const first = Math.floor(-offset / AURORA_SCALE) + 0; // + 0: no -0
  const left = offset + first * AURORA_SCALE;
  const cols = Math.max(2, Math.ceil((windowWidth - left) / AURORA_SCALE));

  return { first, cols, left };
}

/**
 * How a curtain dissolves upward (pf-5lp.75): dense at its lower edge, its rays
 * thinning until nothing is left. Both numbers are the single source for every
 * phase, curtain and width; the falloff is baked into the cached ray, so
 * it follows each column's own lower edge and costs nothing per frame.
 */
export const AURORA_FADE = {
  /** Scene height (0 top of the window, 1 bottom of the sky) where a curtain at rest has fully dissolved. */
  clearAt: 0,
  /** Exponent on the eased falloff; above 1 thins the rays sooner above the lower edge. */
  curve: 1,
} as const;

/** Rays are drawn this much longer than their rest length, times the slow swell (1 at rest). */
export const AURORA_RAY_STRETCH = 0.05;

/** A curtain's rest shape, as fractions of the scene height. */
export type AuroraShape = {
  /** Where the lower edge sits. */
  hem: number;
  /** How far above the scene top the rays start. */
  reach: number;
};

/**
 * Length of the ray whose lower edge is at `edge` (px from the scene top). The
 * reach scales with the edge, so a crest near the top gets a shorter ray and
 * still dissolves by the scene top; a fixed reach would push its clear part off
 * screen and leave a cut line there. At rest it is hem + reach.
 */
export function auroraRayLength(
  edge: number,
  { hem, reach }: AuroraShape,
  swell: number,
): number {
  return edge * (1 + reach / hem) * (1 + AURORA_RAY_STRETCH * swell);
}

/** Where along a ray (0 top, 1 lower edge) a curtain at rest crosses `AURORA_FADE.clearAt`. */
export function auroraClearV({ hem, reach }: AuroraShape): number {
  const length = auroraRayLength(hem, { hem, reach }, 1);

  return clamp(1 - (hem - AURORA_FADE.clearAt) / length, 0, 1);
}

/**
 * Opacity multiplier along a ray, `v` 0 at its top and 1 at its lower edge.
 * Smoothstep eases both ends: it leaves zero with no slope, so there is no
 * line where the curtain stops, and it holds full strength at the lower edge.
 */
export function auroraFade(v: number, shape: AuroraShape): number {
  const clear = auroraClearV(shape);
  const x = clamp((v - clear) / (1 - clear), 0, 1);

  return Math.pow(x * x * (3 - 2 * x), AURORA_FADE.curve);
}

/**
 * How a curtain folds (pf-5lp.77, pf-5lp.78). It is one thin sheet hanging in
 * space, seen from the front. Walking along the sheet, `bends` push it sideways;
 * where they add up to more than a full turn the sheet doubles back, and a
 * screen column then looks through several layers of it. A layer is as bright as
 * it is edge-on (more sheet behind each pixel), so folds are bright, and they
 * move because the sheet moves. The bends share no common wavelength, so folds
 * have no even spacing or width.
 *
 * `mix` scales the bends along the sheet, from none to full: a smooth stretch is
 * the same sheet hanging flat, not a second look. Every phase, curtain and width
 * reads these numbers.
 */
export const AURORA_FOLDS = {
  /**
   * `wave`: scene px per bend. `lean`: how hard it pushes; the sheet doubles
   * back where the leans add up to more than 1. `drift`: radians per second.
   */
  bends: [
    { wave: 540, lean: 1, drift: 0.05 },
    { wave: 337, lean: 0.8, drift: -0.07 },
    { wave: 211, lean: 0.5, drift: 0.1 },
  ],
  /**
   * Where the sheet folds and where it hangs smooth. `amount`: the share of the
   * curtain that folds, 0 none to 1 all. `patch`: typical scene px of one folded
   * or smooth stretch. `drift`: scene px per second the stretches wander. `ease`:
   * how gradually one turns into the other; higher is softer.
   */
  mix: { amount: 0.5, patch: 640, drift: 11, ease: 0.8 },
  /** Scene px the lower edge drops per px the sheet comes toward the viewer, so a fold's layers hang at different heights. */
  tilt: 0.3,
  /** Scene px a fold's upright sides are softened over, each way; without it they are hard bars. */
  sideSoft: 7,
  /** Brightness of a flat sheet; above 1 it makes up for what the raster's soft shoulder absorbs, so a smooth stretch keeps the curtain's old strength. */
  strength: 1.2,
  /** The brightest one layer gets, edge-on (1 is a flat sheet); eases in, so a tight fold never clips. */
  limit: 2.4,
  /** Softness of the lower edge in scene px: `soft` where the sheet is flat or stretched, `crisp` where a layer is `crispAt` times as bright as a flat sheet. */
  edge: { soft: 20, crisp: 5, crispAt: 1.6 },
  /** Scene height (0 top, 1 bottom of the sky) below which the curtain gets only the lightest blur, so both lower edges stay crisp. */
  blurFrom: 0.42,
} as const;

/**
 * How the aurora belongs to the sky behind it (pf-5lp.81). That sky is pale and
 * takes its hue from two corner glows, left and right. Every phase, curtain and
 * width reads these numbers.
 */
export const AURORA_BLEND = {
  /**
   * How far the curtain's hue turns to that of the glow on its side (0 keeps the
   * curtain's own, 1 takes the glow's), and the window share over which left
   * hands over to right, as the sky's own hue does.
   */
  follow: { amount: 0.75, from: 0.1, to: 0.9 },
  /** The curtain's light on the sky: `strength`, how far it spreads (scene px), how far it falls below the curtain, and where it has ended. */
  light: { strength: 0.7, spreadX: 66, spreadY: 95, drop: 55, height: 648 },
  /** The lower edge is lit: how far it goes to white, and the stretch of the ray (0 top, 1 lower edge) that gets there. */
  rim: { white: 0.15, from: 0.78, to: 0.95 },
} as const;

/** Which glow the curtain follows at `u` of the window: 0 the left one, 1 the right one. A share of the window, because the glows are. */
export function auroraSide(u: number): number {
  const { from, to } = AURORA_BLEND.follow;
  const x = clamp((u - from) / (to - from), 0, 1);

  return x * x * (3 - 2 * x);
}

/** How far toward white the ray is at `v` (0 top, 1 lower edge). */
export function auroraRim(v: number): number {
  const { white, from, to } = AURORA_BLEND.rim;
  const x = clamp((v - from) / (to - from), 0, 1);

  return white * x * x * (3 - 2 * x);
}

/** The furthest a bend can push the sheet sideways, in scene px. */
export const AURORA_FOLD_REACH = AURORA_FOLDS.bends.reduce(
  (sum, { wave, lean }) => sum + (lean * wave) / (Math.PI * 2),
  0,
);

/**
 * The slow waves whose sum decides where the sheet folds: `size` in patches (two
 * to a wave), `speed` in drifts, `weight`. They run in opposite directions, so a
 * stretch does not only slide by: it grows, shrinks and changes state in place.
 */
const MIX_WAVES = [
  { size: 1, speed: 1, weight: 1 },
  { size: 0.61, speed: -0.7, weight: 0.8 },
  { size: 1.73, speed: 1.9, weight: 0.6 },
] as const;
const MIX_PEAK = MIX_WAVES.reduce((sum, { weight }) => sum + weight, 0);

/** How strongly the sheet bends, 0 (hangs smooth) to 1 (folds fully), for a sum of `MIX_WAVES`. */
export function auroraFoldAmount(wave: number): number {
  const { amount, ease } = AURORA_FOLDS.mix;
  const x = clamp(
    (wave + (2 * amount - 1) * (MIX_PEAK + ease)) / (2 * ease) + 0.5,
    0,
    1,
  );

  return x * x * (3 - 2 * x);
}

/** Every wave along the sheet: radians per scene px, radians per second, and its turn per step of the walk. */
const SHEET_WAVES = [
  ...AURORA_FOLDS.bends.map(({ wave, drift }) => ({
    k: (Math.PI * 2) / wave,
    rate: drift as number,
  })),
  ...MIX_WAVES.map(({ size, speed }) => {
    const k = Math.PI / (AURORA_FOLDS.mix.patch * size);

    return { k, rate: -k * AURORA_FOLDS.mix.drift * speed };
  }),
].map(({ k, rate }) => ({
  k,
  rate,
  stepSin: Math.sin(k * AURORA_SCALE),
  stepCos: Math.cos(k * AURORA_SCALE),
}));

/**
 * One layer of the sheet crossing one raster column. `s` is where on the sheet
 * it is (scene px), `light` its brightness over the column (1 is a flat sheet
 * that covers it), `density` the same without the share of the column it
 * covers, `edge` the height of its lower edge and `drop` how far that edge falls
 * inside the column (both as `hang` gives them).
 */
export type AuroraLayerVisit = (
  column: number,
  s: number,
  light: number,
  density: number,
  edge: number,
  drop: number,
) => void;

/**
 * Brightness of a sheet that moves `slope` px across the screen per px along
 * itself: 1 / slope, the sheet behind each pixel, easing to `limit` edge-on.
 */
export function auroraSheetDensity(slope: number): number {
  return 1 / Math.hypot(slope, 1 / AURORA_FOLDS.limit);
}

/** The most the lower edge may fall within one reported layer, in the units of `hang` (raster rows). */
const AURORA_RUN_DROP = 2;

/**
 * Walk a curtain's sheet and report every layer each raster column looks
 * through. Steps are one column of sheet, split exactly over the columns they
 * cross, and the brightness belongs to the sheet rather than to the column, so
 * a fold looks the same wherever it falls on the raster and does not flicker as
 * it drifts. `hang` gives the height of the lower edge at `s`, `depth` scene px
 * toward the viewer. The walk sits on the scene grid, so a window only crops it.
 */
export function walkAuroraSheet(
  seed: number,
  t: number,
  { first, cols }: Pick<AuroraGrid, "first" | "cols">,
  hang: (s: number, depth: number) => number,
  visit: AuroraLayerVisit,
): void {
  const { bends } = AURORA_FOLDS;
  const margin = Math.ceil(AURORA_FOLD_REACH / AURORA_SCALE) + 1;
  // The run of sheet inside the current column. A turn ends the run too: were the
  // two sides merged, they would split in one frame when the turn left the column.
  // So does a steep edge, which one ray cannot stand in for.
  let column = 0;
  let heading = 0;
  let covered = 0;
  let light = 0;
  let along = 0;
  let height = 0;
  let low = 0;
  let high = 0;
  let lastX = 0;
  let lastEdge = 0;

  const flush = () => {
    if (covered > 1e-6 && column >= 0 && column < cols) {
      visit(
        column,
        along / light,
        light,
        light / covered,
        height / light,
        low - high,
      );
    }

    covered = 0;
    light = 0;
    along = 0;
    height = 0;
    low = -Infinity;
    high = Infinity;
  };

  // Each wave turns by a fixed angle per step, so rotating it is exact and
  // spares a dozen sines a step.
  const startS = (first - margin) * AURORA_SCALE;
  const sines = SHEET_WAVES.map(({ k, rate }, i) =>
    Math.sin(startS * k + t * rate + seed * (i + 1)),
  );
  const cosines = SHEET_WAVES.map(({ k, rate }, i) =>
    Math.cos(startS * k + t * rate + seed * (i + 1)),
  );

  for (let j = -margin; j <= cols + margin; j += 1) {
    const s = (first + j) * AURORA_SCALE;
    let push = 0;
    let depth = 0;
    let wave = 0;

    for (let i = 0; i < bends.length; i += 1) {
      const swing = bends[i].lean / SHEET_WAVES[i].k;

      push += swing * sines[i];
      depth += swing * cosines[i];
    }

    for (let i = 0; i < MIX_WAVES.length; i += 1) {
      wave += MIX_WAVES[i].weight * sines[bends.length + i];
    }

    for (let i = 0; i < SHEET_WAVES.length; i += 1) {
      const { stepSin, stepCos } = SHEET_WAVES[i];
      const sine = sines[i];

      sines[i] = sine * stepCos + cosines[i] * stepSin;
      cosines[i] = cosines[i] * stepCos - sine * stepSin;
    }

    const bend = auroraFoldAmount(wave);

    depth *= bend;

    const edge = hang(s, depth);

    // Raster position, in columns from the left of the canvas.
    const x = (s + push * bend) / AURORA_SCALE - first;

    if (j === -margin) {
      column = Math.floor(x);
      flush();
    } else {
      // A step is one column of sheet, so its width on screen is its slope.
      const slope = Math.abs(x - lastX);
      const direction = x < lastX ? -1 : 1;
      const density = auroraSheetDensity(slope);
      let from = lastX;
      let cell = Math.floor(lastX);

      while (slope > 0) {
        const wall = direction > 0 ? cell + 1 : cell;
        const inside = direction > 0 ? x <= wall : x >= wall;
        const to = inside ? x : wall;
        const share = Math.abs(to - from);

        if (share > 0) {
          const mix = Math.abs(to - lastX) / slope;
          const start = lastEdge + (edge - lastEdge) * (mix - share / slope);
          const end = lastEdge + (edge - lastEdge) * mix;

          if (
            cell !== column ||
            direction !== heading ||
            Math.max(low, start, end) - Math.min(high, start, end) >
              AURORA_RUN_DROP
          ) {
            flush();
            column = cell;
            heading = direction;
          }

          covered += share;
          light += share * density;
          along +=
            share *
            density *
            (s - AURORA_SCALE * (1 - mix + share / slope / 2));
          height += (share * density * (start + end)) / 2;
          low = Math.max(low, start, end);
          high = Math.min(high, start, end);
        }

        if (inside) break;

        from = wall;
        cell += direction;
      }
    }

    lastX = x;
    lastEdge = edge;
  }

  flush();
}

/**
 * Softness of the lower edge in scene px for a layer of this `density`, plus the
 * `drop` of the edge inside the column, so a steep edge is a ramp, not steps.
 */
export function auroraEdgeSoftness(density: number, drop: number): number {
  const { soft, crisp, crispAt } = AURORA_FOLDS.edge;
  const x = clamp((density - 1) / (crispAt - 1), 0, 1);

  return soft + (crisp - soft) * x * x * (3 - 2 * x) + drop;
}

/** Signed distance from `u` to the nearest copy of a pulse at `centre` that repeats every `period`. */
export function wrapDelta(u: number, centre: number, period: number): number {
  return (
    ((((u - centre + period / 2) % period) + period) % period) - period / 2
  );
}

/** Twinkle multiplier on alpha: 1 at the bright end, (1 - depth) at the dim end. */
export function twinkle(star: Star, t: number, depth: number): number {
  const wave =
    0.5 + 0.5 * Math.sin((t / star.period) * Math.PI * 2 + star.phase);

  return 1 - depth * (1 - wave);
}

export const SHOOTING_MIN_GAP = 40;
export const SHOOTING_MAX_GAP = 75;

/** Seconds until the next shooting star; never under the 40s floor. */
export function nextShootingGap(random: () => number): number {
  return SHOOTING_MIN_GAP + random() * (SHOOTING_MAX_GAP - SHOOTING_MIN_GAP);
}

/** How much of the sky shows at `t` of its height (0 top, 1 bottom). */
export function skyMaskAt(t: number): number {
  const s = clamp((t - 0.2) / 0.8, 0, 1);

  return 1 - s * s * (3 - 2 * s);
}

/** Eased mask stops: opaque at the top, gone by the bottom, no hard edge. */
export function maskGradient(): string {
  const stops: string[] = [];
  const steps = 10;

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;

    stops.push(
      `rgba(0,0,0,${skyMaskAt(t).toFixed(3)}) ${(t * 100).toFixed(0)}%`,
    );
  }

  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

export type EdgeBlur = { height: number; max: number };

/**
 * The viewport edge blur's effective radius at `y` px from the top edge. The
 * six stacked bands step down 1, 1/2, 1/4, 1/8... of the peak as the mask
 * fades out over the band height, which a (1 - y/height)^2 curve follows.
 */
export function edgeBlurAt(y: number, edge: EdgeBlur): number {
  if (edge.height <= 0 || edge.max <= 0) return 0;

  const f = clamp(y / edge.height, 0, 1);

  return edge.max * (1 - f) * (1 - f);
}

/**
 * The light treatment for stars painted above the edge blur: they keep their
 * size and twinkle, but ease toward the very top edge with a slight alpha dip
 * and up to ~0.5px of softening, so they still feel part of the blurred band.
 * `blur` is the local edge blur from edgeBlurAt and `max` the band's peak.
 */
export function edgeSoften(
  blur: number,
  max: number,
): { alpha: number; soften: number } {
  const k = max > 0 ? clamp(blur / max, 0, 1) : 0;

  return { alpha: 1 - 0.3 * k, soften: 0.5 * k };
}
