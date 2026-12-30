"use client";

import { useEffect, useRef, useState } from "react";
import { guardHome } from "@/components/home/home-cover";
import { audioBands, smoothToward } from "@/components/player/audio-bands";
import {
  ambientFrameMs,
  isAmbientHeld,
  subscribeAmbientHold,
} from "./ambient-hold";
import { mixLab, mixRgb, turnHue, type Rgb } from "./aurora-color";
import { GLOW_CELL_PX, createAuroraGlow, type AuroraGlow } from "./aurora-glow";
import {
  RAY_ROWS,
  createAuroraRaster,
  type AuroraRaster,
  type AuroraRay,
} from "./aurora-raster";
import {
  AURORA_BLEND,
  AURORA_FOLDS,
  AURORA_SCALE,
  AURORA_SWAY_EASE_S,
  REST_REACTIVITY,
  SKY_PHASE_PRESET,
  SKY_REF_WIDTH,
  SKY_SCENE_HEIGHT,
  auroraEdgeSoftness,
  auroraFade,
  auroraGrid,
  auroraRayLength,
  auroraRim,
  auroraSide,
  createStarTiles,
  edgeBlurAt,
  edgeSoften,
  mapBands,
  maskGradient,
  nextShootingGap,
  parsePhase,
  parseSkyAnchor,
  resolvePhase,
  sceneOffsetX,
  starCount,
  starSceneX,
  starSceneXs,
  starSceneY,
  twinkle,
  walkAuroraSheet,
  wrapDelta,
} from "./cosmic-sky";
import type {
  AuroraGrid,
  AuroraShape,
  EdgeBlur,
  SkyAnchor,
} from "./cosmic-sky";
import { HORIZON_HOME_LISTENING } from "./horizon-preset";
import { getSkyTuning, subscribeSkyTuning } from "./sky-tuning";
import "./cosmic-sky.css";

/**
 * The cosmic sky: a decorative layer over the top half of the viewport that
 * shows while the horizon is listening (`<html data-listening="true">`).
 * Night gets faint stars, day gets a pale aurora curtain; dusk and dawn borrow
 * one of them at part strength (cosmic-sky.ts).
 *
 * Plain 2D canvases, no WebGL: the stars are a few hundred dots, and the
 * aurora is drawn into a low-resolution canvas the browser upscales, which is
 * the softness it wants. ~30fps, rAF stops when idle or the tab is hidden, no
 * pointer events.
 *
 * Stacking. The aurora and the stars below the edge blur sit under the viewport
 * edge blur (z-index 40), so the blur softens the aurora into the top edge. The
 * stars inside the blur band are painted on a second canvas just above it
 * (z-index 41) so the 32px blur does not erase them. The band is clamped to the
 * empty content margin (viewport-edge-blur.css), so that canvas only ever draws
 * over empty sky, never over a card or the nav (z-index 50 and 60 stay above).
 *
 * If a 2D context is unavailable the CSS fallback in cosmic-sky.css paints a
 * static version of the same two looks.
 */

const DPR_CAP = 1.5;
const FRAME_MS = 30;
const AURORA_PEAK = 0.5;
/** Frozen clock under reduced motion, so the still frame is a good one. */
const REDUCED_T = 11;
/** Where a ray crosses its column's lower-edge height, as a fraction of the ray. */
const EDGE_REST = 0.9775;
/** Blur levels blended by the vertical ramp; adjacent levels crossfade, so there is no step. */
const BLUR_LEVELS = 5;
/** Margin of sky drawn around the visible picture so the blur has real neighbours at the rims, in aurora-canvas px. */
const BLUR_PAD = 32;
/** A brightness pulse crosses 1.8 reference widths per cycle and repeats in space at that period. */
const PULSE_SPAN = 1.8;
/** Stars this far outside the window are not drawn. */
const STAR_CULL = 4;

type Curtain = AuroraShape & {
  /** Radians per second of the fold; 0.31 is a 20s cycle. */
  rate: number;
  folds: number;
  phase: number;
  weight: number;
  /** Seconds between brightness pulses travelling along the curtain. */
  pulse: number;
};

const CURTAINS: readonly Curtain[] = [
  {
    hem: 0.62,
    reach: 0.32,
    rate: 0.33,
    folds: 1.3,
    phase: 0.6,
    weight: 1,
    pulse: 16,
  },
  {
    hem: 0.42,
    reach: 0.3,
    rate: 0.45,
    folds: 1.9,
    phase: 3.1,
    weight: 0.7,
    pulse: 23,
  },
];

type Colors = { top: Rgb; mid: Rgb; base: Rgb; lab?: boolean };

/** Rays baked per curtain, from the left glow's hue to the right one's; enough that neighbours look the same. */
const SIDE_STEPS = 48;

/** How far the phase colours are washed toward white, so they read pastel. */
const PASTEL = 0.45;

const WHITE: Rgb = [255, 255, 255];

const pastel = (c: Rgb, wash: number): Rgb => mixRgb(c, WHITE, wash);

let probe: CanvasRenderingContext2D | null = null;

/** Resolve any CSS colour string (rgb, color(), oklch) to sRGB bytes. */
function toRgb(value: string): Rgb | null {
  if (!value.trim()) return null;

  probe ??= Object.assign(document.createElement("canvas"), {
    width: 1,
    height: 1,
  }).getContext("2d", { willReadFrequently: true });

  if (!probe) return null;

  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);

  const d = probe.getImageData(0, 0, 1, 1).data;

  return d[3] ? [d[0], d[1], d[2]] : null;
}

/**
 * The aurora palette for the current phase, read live from the same tokens the
 * horizon and the nav orb use: --orb-1 and --orb-3 are the ends of
 * --orb-gradient (day: #60a8e2 and #0071c1), --horizon-1 is the blob hue.
 * Nothing is copied here, so a token edit carries through. Washed toward white
 * so day stays bright. `glows` are the sky's own two hues, left and right, which
 * the curtain turns toward (`AURORA_BLEND.follow`).
 */
function readPalette(
  wash: number,
  lab: boolean,
): { curtains: readonly Colors[]; glows: readonly [Rgb, Rgb] } | null {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => toRgb(style.getPropertyValue(name));
  const a = read("--orb-1") ?? read("--horizon-1");
  const b = read("--orb-3") ?? read("--horizon-2") ?? a;

  if (!a || !b) return null;

  // The hue the sky shows on each side: its base with that corner's glow over
  // it, as the horizon paints them while the music plays. The glow's own token is
  // further round the wheel (dawn's rose sits on a bluish base), so matching that
  // would overshoot.
  const base = read("--horizon-base");
  const skySide = (glow: Rgb, corner: 1 | 2): Rgb => {
    const number = (name: string, fallback: number) => {
      const value = parseFloat(
        style.getPropertyValue(`--horizon-${corner}-${name}`),
      );

      return Number.isFinite(value) ? value : fallback;
    };
    const alpha =
      number("alpha", 0) *
      HORIZON_HOME_LISTENING.intensityBoost *
      number("listen-damp", 1);

    return base && alpha > 0 ? mixRgb(base, glow, Math.min(1, alpha)) : glow;
  };
  const glows = [
    skySide(read("--horizon-1") ?? a, 1),
    skySide(read("--horizon-2") ?? b, 2),
  ] as const;
  const [pa, pb] = [pastel(a, wash), pastel(b, wash)];

  if (lab) {
    // Dusk: the orb gradient runs blue, rose, amber. Warm amber at the hem
    // shading through its rose stop to a lavender top (rose toward the blue
    // end, in OKLab). The old blue-to-amber straight blend passed through a
    // grey beige.
    const rose = read("--orb-2");

    if (rose) {
      const pr = pastel(rose, wash);
      const lav = mixLab(pr, pa, 0.55);

      return {
        glows,
        curtains: [
          { base: pb, mid: pr, top: lav, lab: true },
          {
            base: mixLab(pb, pr, 0.5),
            mid: mixLab(pr, lav, 0.5),
            top: lav,
            lab: true,
          },
        ],
      };
    }
  }

  return {
    glows,
    curtains: [
      { base: pa, mid: mixRgb(pa, pb, 0.5), top: pb },
      { base: mixRgb(pa, pb, 0.3), mid: pa, top: mixRgb(pa, pb, 0.7) },
    ],
  };
}

const STAR_COLORS: readonly Rgb[] = [
  [196, 212, 255],
  [220, 230, 255],
  [255, 247, 238],
];

/**
 * One ray, top to bottom: the pastel gradient, fully clear up top and rising
 * toward a bright lower edge (`auroraFade`) that is lit toward white
 * (`auroraRim`). Computed once per curtain and palette, so the fade is real
 * transparency and adds no per-frame work.
 */
function makeCurtainRay(curtain: Colors, shape: AuroraShape): AuroraRay {
  const ray = new Float32Array(RAY_ROWS * 4);
  const blend = curtain.lab ? mixLab : mixRgb;

  for (let i = 0; i < RAY_ROWS; i += 1) {
    const v = i / (RAY_ROWS - 1);
    const color =
      v < 0.55
        ? blend(curtain.top, curtain.mid, v / 0.55)
        : blend(curtain.mid, curtain.base, (v - 0.55) / 0.45);
    const body = 0.22 + 0.78 * Math.pow(v, 1.7);

    ray.set(
      [...mixRgb(color, WHITE, auroraRim(v)), body * auroraFade(v, shape)],
      i * 4,
    );
  }

  return ray;
}

/**
 * A curtain's rays from the left side of the window to the right: the same ray
 * with its hue turned to the glow on that side, so the curtain and the sky
 * beside it change colour together.
 */
function makeSideRays(
  curtain: Colors,
  shape: AuroraShape,
  glows: readonly [Rgb, Rgb],
): AuroraRay[] {
  const [left, right] = glows.map((glow) => {
    const turn = (c: Rgb) => turnHue(c, glow, AURORA_BLEND.follow.amount);

    return makeCurtainRay(
      {
        ...curtain,
        top: turn(curtain.top),
        mid: turn(curtain.mid),
        base: turn(curtain.base),
      },
      shape,
    );
  });

  return Array.from({ length: SIDE_STEPS }, (_, k) => {
    const side = k / (SIDE_STEPS - 1);

    return left.map((value, i) => value + (right[i] - value) * side);
  });
}

/** A white-ish soft disc, for the softened stars at the very top edge. */
function makeGlowSprite(color: Rgb): HTMLCanvasElement {
  const size = 32;
  const sprite = document.createElement("canvas");

  sprite.width = size;
  sprite.height = size;

  const context = sprite.getContext("2d");

  if (!context) return sprite;

  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);

  for (let i = 0; i <= 6; i += 1) {
    const t = i / 6;
    const alpha = (1 - t) * (1 - t) * (3 - 2 * (1 - t));

    gradient.addColorStop(
      t,
      `rgba(${color[0]},${color[1]},${color[2]},${alpha.toFixed(3)})`,
    );
  }

  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return sprite;
}

type Shooting = {
  start: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
};

export function CosmicSky() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const starsRef = useRef<HTMLCanvasElement | null>(null);
  const auroraRef = useRef<HTMLCanvasElement | null>(null);
  const topStarsRef = useRef<HTMLCanvasElement | null>(null);
  const glowRef = useRef<HTMLCanvasElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    const starsCanvasMaybe = starsRef.current;
    const auroraCanvasMaybe = auroraRef.current;
    const topCanvasMaybe = topStarsRef.current;
    const starsCtxMaybe = starsCanvasMaybe?.getContext("2d") ?? null;
    const auroraCtxMaybe = auroraCanvasMaybe?.getContext("2d") ?? null;
    const topCtxMaybe = topCanvasMaybe?.getContext("2d") ?? null;
    const glowCanvasMaybe = glowRef.current;
    const glowCtxMaybe = glowCanvasMaybe?.getContext("2d") ?? null;

    if (
      !root ||
      !starsCanvasMaybe ||
      !auroraCanvasMaybe ||
      !topCanvasMaybe ||
      !starsCtxMaybe ||
      !auroraCtxMaybe ||
      !topCtxMaybe ||
      !glowCanvasMaybe ||
      !glowCtxMaybe
    ) {
      setFallback(true);
      return;
    }

    const rootEl: HTMLDivElement = root;
    const starsCanvas: HTMLCanvasElement = starsCanvasMaybe;
    const auroraCanvas: HTMLCanvasElement = auroraCanvasMaybe;
    const topCanvas: HTMLCanvasElement = topCanvasMaybe;
    const starsCtx: CanvasRenderingContext2D = starsCtxMaybe;
    const auroraCtx: CanvasRenderingContext2D = auroraCtxMaybe;
    const topCtx: CanvasRenderingContext2D = topCtxMaybe;
    const glowCanvas: HTMLCanvasElement = glowCanvasMaybe;
    const glowCtx: CanvasRenderingContext2D = glowCtxMaybe;

    const html = document.documentElement;
    /**
     * The scene anchor. Production is always centred: the dev-only
     * `?skyAnchor=left` compare (src/components/dev/sky-anchor-script.ts) is
     * dropped here with the NODE_ENV test, so the attribute is never read.
     */
    const readAnchor = (): SkyAnchor =>
      process.env.NODE_ENV === "production"
        ? "center"
        : parseSkyAnchor(html.dataset.skyAnchor);
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    // The fixed star tiles; the window never changes them (pf-5lp.44).
    const tiles = createStarTiles();
    // The aurora is drawn sharp into rawCanvas, then composed into auroraCanvas
    // through the progressive blur. rawCanvas reaches BLUR_PAD columns past both
    // sides of the window and padCanvas extends its top row, so blurring never
    // fades the left, right or top rim.
    const makeLayer = () => {
      const canvas = document.createElement("canvas");

      return { canvas, ctx: canvas.getContext("2d") };
    };
    const raw = makeLayer();
    const padded = makeLayer();
    const level = makeLayer();
    /** Per curtain, its rays from the left side of the window to the right. */
    let curtainRays: AuroraRay[][] = [];
    /** Which of those rays each raster column uses. */
    let sideOf = new Uint8Array(0);
    let raster: AuroraRaster | null = null;
    let rasterImage: ImageData | null = null;
    let glow: AuroraGlow | null = null;
    let glowImage: ImageData | null = null;
    let paletteKey = "";
    const glowSprites = STAR_COLORS.map(makeGlowSprite);
    let edgeEl: Element | null = null;

    /** The live top-band blur, which ramps on its own CSS transition. */
    const readEdgeBlur = (): EdgeBlur => {
      if (!edgeEl || !edgeEl.isConnected) {
        edgeEl = document.querySelector(".wd-edge-blur--top");
      }

      if (!edgeEl) return { height: 0, max: 0 };

      const style = getComputedStyle(edgeEl);

      return {
        height:
          parseFloat(style.getPropertyValue("--edge-blur-frame-height")) || 0,
        max: parseFloat(style.getPropertyValue("--edge-blur-frame-max")) || 0,
      };
    };

    /*
     * The sky is a fixed scene the window crops (cosmic-sky.ts, pf-5lp.42):
     * `width` is the window, `height` the scene's fixed height, `anchor` where
     * the scene sits in the window and `grid` the aurora raster columns it
     * needs. Scene x of window x is x - offsetX.
     */
    let width = 0;
    let height = SKY_SCENE_HEIGHT;
    let dpr = 1;
    let anchor: SkyAnchor = readAnchor();
    let offsetX = 0;
    let grid: AuroraGrid = { first: 0, cols: 2, left: 0 };
    const auroraScale = AURORA_SCALE;
    let frame = 0;
    let clock = 0;
    /** The bass sway the curtain has caught up with (`AURORA_SWAY_EASE_S`). */
    let sway = REST_REACTIVITY.sway;
    let last = 0;
    let stars = 0;
    let aurora = 0;
    let shooting: Shooting | null = null;
    let nextShot = 25 + Math.random() * 20;
    let cleared = true;

    const resize = () => {
      const rect = root.getBoundingClientRect();

      width = Math.max(1, Math.round(rect.width));
      height = SKY_SCENE_HEIGHT;
      dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      anchor = readAnchor();
      offsetX = sceneOffsetX(width, anchor);
      grid = auroraGrid(width, anchor);
      starsCanvas.width = Math.round(width * dpr);
      starsCanvas.height = Math.round(height * dpr);
      topCanvas.width = starsCanvas.width;
      topCanvas.height = starsCanvas.height;
      auroraCanvas.width = grid.cols;
      auroraCanvas.height = Math.max(2, Math.round(height / auroraScale));
      // Each raster column is AURORA_SCALE CSS px wide, on a scene grid: the
      // canvas is placed by `left` so the picture only ever translates.
      auroraCanvas.style.left = `${grid.left}px`;
      auroraCanvas.style.width = `${grid.cols * auroraScale}px`;
      auroraCanvas.style.height = `${height}px`;
      raw.canvas.width = auroraCanvas.width + BLUR_PAD * 2;
      raw.canvas.height = auroraCanvas.height;
      raster = createAuroraRaster(raw.canvas.width, raw.canvas.height);
      rasterImage = new ImageData(raster.pixels, raster.cols, raster.rows);
      sideOf = Uint8Array.from({ length: raster.cols }, (_, x) =>
        Math.round(
          auroraSide((x - BLUR_PAD + 0.5) / grid.cols) * (SIDE_STEPS - 1),
        ),
      );
      glow = createAuroraGlow(grid.first - BLUR_PAD, raster.cols);
      glowImage = new ImageData(glow.pixels, glow.cols, glow.rows);
      glowCanvas.width = glow.cols;
      glowCanvas.height = glow.rows;
      glowCanvas.style.left = `${grid.left - BLUR_PAD * auroraScale + glow.offset}px`;
      glowCanvas.style.width = `${glow.cols * GLOW_CELL_PX}px`;
      glowCanvas.style.height = `${glow.rows * GLOW_CELL_PX}px`;
      level.canvas.width = auroraCanvas.width;
      level.canvas.height = auroraCanvas.height;
      padded.canvas.width = raw.canvas.width;
      padded.canvas.height = auroraCanvas.height + BLUR_PAD;
      cleared = false;
      // A resize clears the canvases, so repaint in the same frame.
      draw(0);
      wake();
    };

    const clear = () => {
      if (cleared) return;

      for (const [ctx, canvas] of [
        [starsCtx, starsCanvas],
        [topCtx, topCanvas],
      ] as const) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }

      clearAurora();
      cleared = true;
    };

    /** The curtain and the light it throws go together. */
    const clearAurora = () => {
      auroraCtx.clearRect(0, 0, auroraCanvas.width, auroraCanvas.height);
      glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    };

    /**
     * Two folded curtains (`walkAuroraSheet`): each layer of sheet a column
     * looks through is one ray, as bright as the sheet it shows and hanging at
     * its own height, so folds glow and their lower edges loop. Along the sheet
     * the light only varies as wide, slow swells. Bass deepens the sway, mid
     * brightens the curtain, a slow pulse travels along each one.
     */
    const drawAurora = (
      t: number,
      alpha: number,
      fold: number,
      bright: number,
      shimmer: number,
    ) => {
      const rawCtx = raw.ctx;

      if (!rawCtx || !raster || !rasterImage) return;

      const target = raster;
      const h = target.rows;

      const sheet = {
        first: grid.first - BLUR_PAD,
        cols: target.cols,
      };

      target.clear();

      CURTAINS.forEach((curtain, index) => {
        const rays = curtainRays[index];
        const pulsePos = ((t / curtain.pulse) % 1) * PULSE_SPAN - 0.4;

        const hang = (s: number, depth: number) => {
          const angle = (s / SKY_REF_WIDTH) * 6.283 * curtain.folds;
          const swing =
            0.1 * Math.sin(angle + t * curtain.rate + curtain.phase) +
            0.05 * Math.sin(angle * 2.2 - t * curtain.rate * 1.4) +
            0.022 * Math.sin(angle * 4.6 + t * curtain.rate * 2.1);

          return (
            (curtain.hem + swing * fold) * h +
            (depth * AURORA_FOLDS.tilt) / auroraScale
          );
        };

        walkAuroraSheet(
          curtain.phase,
          t,
          sheet,
          hang,
          (x, s, light, density, edge, drop) => {
            // u is the place on the sheet in reference widths (0..1 across the
            // 1440 reference window), never a share of the window.
            const u = s / SKY_REF_WIDTH;
            // Two wide swells drifting sideways at different speeds.
            const swell =
              1 +
              0.16 * Math.sin(u * 6.283 * 1.2 + t * 0.21 + curtain.phase * 2) +
              (0.08 + shimmer * 0.12) *
                Math.sin(u * 6.283 * 2.1 - t * 0.29 + curtain.phase);
            // The pulse and the side fade repeat every reference width (the
            // pulse every PULSE_SPAN), so any window width sees the same sky.
            const pulse =
              1 +
              0.45 *
                Math.exp(-((wrapDelta(u, pulsePos, PULSE_SPAN) / 0.14) ** 2));
            const sides = 0.65 + 0.35 * Math.abs(Math.sin(Math.PI * u));
            const a =
              alpha *
              bright *
              curtain.weight *
              swell *
              pulse *
              sides *
              AURORA_FOLDS.strength *
              light;

            if (a < 0.004) return;

            const length = auroraRayLength(edge, curtain, swell);

            target.add(
              x,
              rays[sideOf[x]],
              edge - length * EDGE_REST,
              length,
              a,
              auroraEdgeSoftness(density, drop * auroraScale) / auroraScale,
            );
          },
        );
      });

      target.resolve();
      rawCtx.putImageData(rasterImage, 0, 0);

      if (glow && glowImage) {
        glow.update(target);
        glowCtx.putImageData(glowImage, 0, 0);
      }
    };

    /**
     * The aurora blur: lightest at the bright hem, heavier toward the top. The
     * picture is blurred at a few fixed radii, and each copy is weighted by a
     * vertical gradient so neighbouring radii crossfade (premultiplied,
     * additive), which reads as one continuous focus falloff. The stars are
     * separate canvases and are never blurred.
     */
    const composeAurora = (blurMin: number, blurMax: number, curve: number) => {
      const w = auroraCanvas.width;
      const h = auroraCanvas.height;
      const rawCtx = raw.ctx;
      const padCtx = padded.ctx;
      const levelCtx = level.ctx;

      auroraCtx.clearRect(0, 0, w, h);

      if (
        !rawCtx ||
        !padCtx ||
        !levelCtx ||
        !("filter" in levelCtx) ||
        blurMax <= 0.05
      ) {
        auroraCtx.drawImage(raw.canvas, -BLUR_PAD, 0);
        return;
      }

      const p = BLUR_PAD;

      padCtx.clearRect(0, 0, w + p * 2, h + p);
      // Three weighted copies (1/4, 1/2, 1/4) soften the folds' upright sides.
      const side = AURORA_FOLDS.sideSoft / auroraScale;

      padCtx.globalCompositeOperation = "lighter";

      for (const [dx, weight] of [
        [-side, 0.25],
        [0, 0.5],
        [side, 0.25],
      ]) {
        padCtx.globalAlpha = weight;
        padCtx.drawImage(raw.canvas, dx, p);
      }

      padCtx.globalAlpha = 1;
      padCtx.globalCompositeOperation = "source-over";
      padCtx.drawImage(padded.canvas, 0, p, w + p * 2, 1, 0, 0, w + p * 2, p);

      const lo = Math.min(blurMin, blurMax) / auroraScale;
      const hi = blurMax / auroraScale;
      const hemY = AURORA_FOLDS.blurFrom * h;
      const steps = 16;

      auroraCtx.globalCompositeOperation = "lighter";

      for (let k = 0; k < BLUR_LEVELS; k += 1) {
        const gradient = levelCtx.createLinearGradient(0, 0, 0, h);
        let used = false;

        for (let i = 0; i <= steps; i += 1) {
          const y = (i / steps) * h;
          const f = Math.pow(
            Math.min(1, Math.max(0, (hemY - y) / hemY)),
            curve,
          );
          const weight = Math.max(0, 1 - Math.abs(f * (BLUR_LEVELS - 1) - k));

          if (weight > 0) used = true;
          gradient.addColorStop(i / steps, `rgba(0,0,0,${weight.toFixed(4)})`);
        }

        if (!used) continue;

        const radius = lo + (hi - lo) * (k / (BLUR_LEVELS - 1));

        levelCtx.globalCompositeOperation = "source-over";
        levelCtx.clearRect(0, 0, w, h);
        levelCtx.filter =
          radius > 0.05 ? `blur(${radius.toFixed(2)}px)` : "none";
        levelCtx.drawImage(padded.canvas, -p, -p);
        levelCtx.filter = "none";
        levelCtx.globalCompositeOperation = "destination-in";
        levelCtx.fillStyle = gradient;
        levelCtx.fillRect(0, 0, w, h);
        auroraCtx.drawImage(level.canvas, 0, 0);
      }

      auroraCtx.globalCompositeOperation = "source-over";
    };

    const drawStars = (
      t: number,
      alpha: number,
      lift: number,
      depth: number,
      drift: boolean,
    ) => {
      starsCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      starsCtx.clearRect(0, 0, width, height);
      topCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      topCtx.clearRect(0, 0, width, height);

      const tuning = getSkyTuning();
      const count = starCount(tuning.starDensity);
      const edge = readEdgeBlur();

      for (const { tile, stars: pool } of tiles) {
        for (let i = 0; i < count; i += 1) {
          const star = pool[i];
          // Scene position (seed and time only), then the window's crop of its copies.
          const sceneX = starSceneX(star, tile, t, drift);

          for (const sx of starSceneXs(
            sceneX,
            -offsetX - STAR_CULL,
            width - offsetX + STAR_CULL,
          )) {
            const x = sx + offsetX;
            const y = starSceneY(star);
            const base =
              star.baseAlpha *
              twinkle(star, t, depth) *
              tuning.starBrightness *
              lift *
              alpha;

            if (base < 0.01) continue;

            const color = STAR_COLORS[star.layer];
            const inBand = y < edge.height;
            // Stars in the blur band are painted above it so the blur cannot erase
            // them; the rest stay below, like the aurora.
            const ctx = inBand ? topCtx : starsCtx;
            const soft = inBand
              ? edgeSoften(edgeBlurAt(y, edge), edge.max)
              : { alpha: 1, soften: 0 };
            const a = Math.min(1, base * soft.alpha);

            if (soft.soften > 0.08) {
              const size = (star.radius + soft.soften) * 2.6;

              ctx.globalAlpha = a;
              ctx.drawImage(
                glowSprites[star.layer],
                x - size / 2,
                y - size / 2,
                size,
                size,
              );
              ctx.globalAlpha = 1;
            } else {
              ctx.fillStyle = `rgba(${color[0]},${color[1]},${color[2]},${a.toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(x, y, star.radius, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      if (shooting) {
        const p = (t - shooting.start) / 1.2;

        if (p >= 1) {
          shooting = null;
        } else {
          const headX = shooting.x + offsetX + shooting.dx * p;
          const headY = shooting.y + shooting.dy * p;
          const tail = 0.16;
          const gradient = starsCtx.createLinearGradient(
            headX,
            headY,
            headX - shooting.dx * tail,
            headY - shooting.dy * tail,
          );
          const peak =
            0.34 * Math.sin(Math.PI * p) * alpha * tuning.starBrightness;

          gradient.addColorStop(0, `rgba(230,238,255,${peak.toFixed(3)})`);
          gradient.addColorStop(1, "rgba(230,238,255,0)");
          starsCtx.strokeStyle = gradient;
          starsCtx.lineWidth = 1;
          starsCtx.lineCap = "round";
          starsCtx.beginPath();
          starsCtx.moveTo(headX, headY);
          starsCtx.lineTo(
            headX - shooting.dx * tail,
            headY - shooting.dy * tail,
          );
          starsCtx.stroke();
        }
      }
    };

    /** Returns true while something is still moving and another frame is needed. */
    function draw(dt: number): boolean {
      const reduced = reducedQuery.matches;
      const tuning = getSkyTuning();
      const listening = html.dataset.listening === "true";
      const phase = resolvePhase(
        parsePhase(html.dataset.phase),
        tuning.phaseOverride,
      );
      const target = SKY_PHASE_PRESET[phase];

      // A phase change is a snap: the theme switch is one view-transition
      // crossfade of the whole page (150ms), so the sky just has to repaint in
      // the new phase inside it. Colours are re-read from the new phase tokens.
      stars = target.stars;
      aurora = target.aurora;

      const key = `${html.dataset.phase ?? ""}`;

      if (key !== paletteKey || curtainRays.length === 0) {
        const palette = readPalette(target.wash ?? PASTEL, target.lab ?? false);

        if (palette) {
          curtainRays = palette.curtains.map((colors, index) =>
            makeSideRays(colors, CURTAINS[index], palette.glows),
          );
          paletteKey = key;
        }
      }

      // The fade is the CSS opacity transition on the layer roots (same tokens
      // and curve as the horizon swell), read here only to know when to stop.
      const opacity = parseFloat(getComputedStyle(rootEl).opacity);
      const visible = opacity > 0.001;

      if (!visible) {
        clear();
        return listening;
      }

      cleared = false;
      clock += reduced ? 0 : dt;

      const t = reduced ? REDUCED_T : clock;
      const bands = reduced ? null : audioBands.getBands();
      const react = bands ? mapBands(bands, tuning) : REST_REACTIVITY;

      sway = reduced
        ? REST_REACTIVITY.sway
        : smoothToward(
            sway,
            react.sway,
            dt,
            AURORA_SWAY_EASE_S,
            AURORA_SWAY_EASE_S,
          );

      const starAlpha = stars * (target.starGain ?? 1);
      const phaseGain =
        phase === "dawn"
          ? tuning.dawnAuroraGain
          : phase === "day"
            ? tuning.dayAuroraGain
            : 1;
      const auroraAlpha = aurora * phaseGain;

      if (starAlpha > 0.003) {
        if (!reduced && !shooting && starAlpha > 0.4 && clock >= nextShot) {
          const angle = Math.PI / 8 + Math.random() * 0.3;

          shooting = {
            start: clock,
            x: SKY_REF_WIDTH * (0.15 + Math.random() * 0.5),
            y: height * (0.05 + Math.random() * 0.25),
            dx: Math.cos(angle) * SKY_REF_WIDTH * 0.22,
            dy: Math.sin(angle) * SKY_REF_WIDTH * 0.22,
          };
          nextShot = clock + 1.2 + nextShootingGap(Math.random);
        }

        drawStars(t, starAlpha, react.lift, react.twinkleDepth, !reduced);
      } else {
        for (const [ctx, canvas] of [
          [starsCtx, starsCanvas],
          [topCtx, topCanvas],
        ] as const) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }

      if (auroraAlpha > 0.003) {
        drawAurora(
          t * tuning.auroraSpeed,
          AURORA_PEAK * auroraAlpha * tuning.auroraOpacity * react.lift,
          sway,
          react.auroraBright,
          react.shimmer,
        );
        composeAurora(tuning.blurMin, tuning.blurMax, tuning.blurCurve);
      } else {
        clearAurora();
      }

      // Under reduced motion the picture is still once the fade has finished.
      return !(reduced && listening && opacity >= 0.999);
    }

    // Covered by the drawer: hold the frame, the way a hidden tab does. The
    // horizon shader makes the same call off the same flag.
    const covered = isAmbientHeld;

    const tick = (now: number) => {
      frame = 0;

      if (document.hidden || covered()) {
        last = 0;
        return;
      }

      const elapsed = now - last;

      if (last !== 0 && elapsed < Math.max(FRAME_MS, ambientFrameMs())) {
        frame = requestAnimationFrame(tick);
        return;
      }

      const dt = last === 0 ? 0 : Math.min(elapsed / 1000, 0.1);

      last = now;

      if (draw(dt)) frame = requestAnimationFrame(tick);
      else last = 0;
    };

    function wake() {
      if (frame || document.hidden || covered()) return;

      last = 0;
      frame = requestAnimationFrame(tick);
    }

    // What the picture depends on, apart from the drawer's cover. A flip of
    // only data-overlay-open changes nothing on screen, so it must not pay for
    // a synchronous aurora composite on the first frame of the drawer's flight.
    const pictureKey = () =>
      `${html.dataset.listening ?? ""}|${html.dataset.phase ?? ""}|${reducedQuery.matches}`;
    // The picture on screen was drawn for the current key (the mount's own
    // draw ran above). Starting from "" made the first drawer open of a
    // session repaint the whole sky synchronously on its first flight frame.
    let drawnKey = pictureKey();

    const onChange = () => {
      const key = pictureKey();

      // Repaint synchronously so a phase change lands inside the theme
      // view-transition's snapshot instead of a frame after it.
      if (!covered() || key !== drawnKey) draw(0);
      drawnKey = key;
      wake();
    };

    const observer = new MutationObserver(onChange);

    observer.observe(html, {
      attributes: true,
      attributeFilter: ["data-listening", "data-phase", "data-overlay-open"],
    });

    // The sky is under the covered page: it re-sizes once when that ends.
    const onSize = guardHome(resize);
    const resizeObserver = new ResizeObserver(() => onSize());

    resizeObserver.observe(root);

    // Dev compare only: a flip of `?skyAnchor` re-places the scene.
    const anchorObserver =
      process.env.NODE_ENV === "production"
        ? null
        : new MutationObserver(resize);

    anchorObserver?.observe(html, {
      attributes: true,
      attributeFilter: ["data-sky-anchor"],
    });
    document.addEventListener("visibilitychange", onChange);
    const unsubscribeHold = subscribeAmbientHold(onChange);
    reducedQuery.addEventListener("change", onChange);

    const unsubscribe = subscribeSkyTuning(onChange);

    resize();
    wake();

    return () => {
      cancelAnimationFrame(frame);
      frame = 0;
      observer.disconnect();
      unsubscribeHold();
      onSize.dispose();
      resizeObserver.disconnect();
      anchorObserver?.disconnect();
      document.removeEventListener("visibilitychange", onChange);
      reducedQuery.removeEventListener("change", onChange);
      unsubscribe();
    };
  }, []);

  const mask = maskGradient();
  return (
    <>
      {/* The aurora's light on the sky: under it, taller, and on the same fade. */}
      <div
        aria-hidden="true"
        data-cosmic-sky-glow=""
        className="cosmic-sky pointer-events-none fixed inset-x-0 top-0"
        style={{ height: AURORA_BLEND.light.height }}
      >
        <canvas ref={glowRef} className="cosmic-sky-canvas" />
      </div>
      <div
        ref={rootRef}
        aria-hidden="true"
        data-cosmic-sky=""
        data-fallback={fallback ? "" : undefined}
        className="cosmic-sky pointer-events-none fixed inset-x-0 top-0"
        style={{
          height: SKY_SCENE_HEIGHT,
          maskImage: mask,
          WebkitMaskImage: mask,
        }}
      >
        <canvas ref={auroraRef} className="cosmic-sky-canvas" />
        <canvas ref={starsRef} className="cosmic-sky-canvas" />
        {fallback ? <div className="cosmic-sky-fallback" /> : null}
      </div>
      <div
        aria-hidden="true"
        data-cosmic-sky-top=""
        className="cosmic-sky cosmic-sky--top pointer-events-none fixed inset-x-0 top-0"
        style={{
          height: SKY_SCENE_HEIGHT,
          maskImage: mask,
          WebkitMaskImage: mask,
        }}
      >
        <canvas ref={topStarsRef} className="cosmic-sky-canvas" />
      </div>
    </>
  );
}
