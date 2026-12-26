"use client";

import { useEffect, useRef } from "react";
import { guardHome } from "@/components/home/home-cover";
import { afterFirstPaint } from "@/lib/first-paint";
import {
  ambientFrameMs,
  isAmbientHeld,
  subscribeAmbientHold,
} from "./ambient-hold";
import type {
  HorizonListeningTuning,
  HorizonMotionTuning,
  HorizonMotionVariant,
} from "./horizon-background";
import {
  alternateCycle,
  alternateProgress,
  baseStrength,
  breatheIntensity,
} from "./horizon-intensity";
import {
  getLiveListeningTuning,
  subscribeLiveListeningTuning,
} from "./listening-tuning";
import { glowBlurFactor } from "./glow-blur";
import {
  SECOND_BLOB_DELAY_RATIO,
  SECOND_BLOB_PERIOD_RATIO,
} from "./horizon-shared";
import "./horizon-motion.css";

/**
 * WebGL twin of HorizonBackground.
 *
 * One full-screen quad and one fragment shader: the backdrop gradient and the
 * two glow ellipses are composited per pixel, then the colour is computed in
 * highp float and dithered by a fraction of an 8-bit LSB before it is written.
 *
 * The blurred blob alphas are not approximated in the shader. They are rendered
 * once into a small 2D canvas with the browser's own canvas blur (quarter scale,
 * plus a three-blur-radius margin so the viewport edge keeps the mass CSS would
 * blur in from outside), then sampled as one RGBA texture (R = blob 1,
 * G = blob 2). That makes the shader's soft edge the same blurred shape the CSS
 * renderer paints, including the curvature of the ellipses, instead of an
 * analytic falloff that misses the CSS alpha by a couple of levels.
 *
 * Phase colours, alphas and geometry still come from the computed --horizon-*
 * tokens, read on a mutation (data-phase, data-mode, class) and on resize. The
 * theme change itself is a crossfade of two page snapshots, so the shader has
 * nothing to interpolate: it draws one frame with the new palette, inside the
 * same frame the browser snapshots.
 *
 * The motion clock starts from the CSS layer's own animation time so the two
 * renderers are in phase when the canvas fades in, and it advances only while
 * frames run (hidden tabs and static mode freeze it, like animation-play-state).
 *
 * The rAF loop is demand-driven: it runs while a motion variant is active, is
 * cancelled while the tab is hidden, and in static mode only renders when a
 * token, resize or parameter change asks for a frame.
 *
 * The listening swell runs on the same clock. A 0..1 value chases its target
 * with an asymmetric ramp (the preset's in/out durations on --ease-calm, or one
 * short crossfade under reduced motion); a pause mid-ramp retargets from the
 * current value, so it reverses without a jump. The value feeds the strength,
 * the breathe period and amplitude, and a second coverage texture baked at the
 * preset's blur factor, which is crossfaded instead of rebuilt per frame.
 */

const DEFAULT_TUNING: Required<HorizonMotionTuning> = {
  driftPeriod: 110,
  driftTravelX: 1.5,
  driftTravelY: 1,
  breathePeriod: 16,
  breatheScale: 2,
  breatheDepth: 13,
  intensityAmp: 0,
  nightIntensityScale: 0.6,
  intensityPeak: "core",
  baseIntensity: 1,
  nightBaseIntensity: 1,
};

/**
 * The blurred coverage texture is built at a quarter of CSS resolution. Every
 * resize re-bakes it (pf-5lp.40), and a bake is GPU raster that grows with the
 * texture area and the blur radius, twice over while listening (the soft
 * texture). At half resolution a music-mode drag ran at p95 54ms with 9-12
 * frames over 50ms per 2.8s; a quarter keeps the blur sigma at 20+ texels (the
 * smallest glow blur is 81px) and differs from half by at most one 8-bit
 * level, under the shader's own dither (mean 0.01-0.04 levels).
 */
const TEXTURE_SCALE = 0.25;
/** Margin around the viewport so the blur keeps the mass CSS sees off-screen. */
const TEXTURE_MARGIN_SIGMAS = 3;

const VERTEX_SOURCE = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SOURCE = `
precision highp float;

uniform vec2 uRes;
uniform vec3 uBase;
uniform vec3 uMid;
uniform vec3 uHorizon3;
uniform float uMidAt;
uniform sampler2D uBlurTex;
uniform sampler2D uBlurSoftTex;
uniform vec2 uBlobUvScale;
uniform vec2 uBlobUvOffset;
uniform vec3 uBlobColor1;
uniform vec3 uBlobColor2;
uniform float uAlpha1;
uniform float uAlpha2;
uniform vec2 uDrift1;
uniform vec2 uDrift2;
uniform float uScale1;
uniform float uScale2;
uniform float uOpacity1;
uniform float uOpacity2;
uniform float uDither;
uniform float uListen;
uniform float uListenScale;
uniform float uListenLift;
/*
 * Soft-focus radius, in UV units of the coverage texture. 0 is the default on
 * every route and the branch below is skipped entirely, so the default picture
 * keeps its single-fetch path.
 */
uniform vec2 uSoftUv;

/* max(x, 0) with its corner rounded over +-w: C1, and equal to x past w. */
float rampSoft(float x, float w) {
  float t = clamp(x + w, 0.0, 2.0 * w);
  return x >= w ? x : t * t / (4.0 * w);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

/*
 * The listening transform is a second scale + lift on top of the breathe:
 * the scale is anchored to the bottom centre so the glow climbs the page, and
 * the lift is added after the scale (screen space), matching the CSS layer's
 * translateY(...) scale(...) with transform-origin 50% 100%.
 */
vec2 listenUv(vec2 world, float scale, vec2 drift, float listenScale, float lift) {
  vec2 center = uRes * 0.5;
  vec2 q = center + (world - drift - center) / max(scale, 0.0001);
  vec2 origin = vec2(center.x, uRes.y);
  vec2 local = origin + (q + vec2(0.0, lift) - origin) / max(listenScale, 0.0001);
  return local * uBlobUvScale + uBlobUvOffset;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float v = clamp(1.0 - frag.y / uRes.y, 0.0, 1.0);
  // The blob boxes are top-down CSS pixels; gl_FragCoord is bottom-up.
  vec2 world = vec2(frag.x, uRes.y - frag.y);

  /*
   * The vertical ramp is base -> mid from 0.7 to uMidAt, then mid -> horizon3 to
   * the bottom. As plain mixes the slope jumps at each stop, and the eye turns
   * that kink in a smooth gradient into a visible band edge
   * (a Mach band), whatever the bit depth. Write it as the base colour plus a
   * slope change at each stop, and round each slope change with a quadratic
   * blend (rampSoft), so the slope is continuous through the stops.
   */
  vec3 slope1 = (uMid - uBase) / max(uMidAt - 0.7, 0.0001);
  vec3 slope2 = (uHorizon3 - uMid) / max(1.0 - uMidAt, 0.0001);
  vec3 color = uBase
    + slope1 * rampSoft(v - 0.7, 0.08)
    + (slope2 - slope1) * rampSoft(v - uMidAt, 0.08);

  vec2 uv = listenUv(world, uScale1, uDrift1, uListenScale, uListenLift);
  vec2 blurred = texture2D(uBlurTex, uv).rg;
  /*
   * The listening texture is the same coverage baked once at the preset's blur
   * factor. Crossfade the two samples instead of rebuilding the texture while
   * the swell runs; at uListen 0 the second sample is skipped entirely, so the
   * default picture keeps its single fetch.
   */
  vec2 blurredSoft =
    uListen > 0.0 ? texture2D(uBlurSoftTex, uv).rg : vec2(0.0);

  /*
   * Soft focus: a four-tap box on the coverage texture, scaled by the radius.
   * Both blobs share one coverage UV (the texture carries blob 1 in .r and blob
   * 2 in .g), so one box softens both. Sampling the low-frequency coverage is
   * the cheap "mip-like" route, and the dither below is still added per pixel
   * afterwards, so the grain that hides banding survives the softening.
   */
  if (uSoftUv.x > 0.0 || uSoftUv.y > 0.0) {
    vec2 dx = vec2(uSoftUv.x, 0.0);
    vec2 dy = vec2(0.0, uSoftUv.y);

    blurred = (blurred * 2.0
      + texture2D(uBlurTex, uv + dx).rg
      + texture2D(uBlurTex, uv - dx).rg
      + texture2D(uBlurTex, uv + dy).rg
      + texture2D(uBlurTex, uv - dy).rg) / 6.0;

    if (uListen > 0.0) {
      blurredSoft = (blurredSoft * 2.0
        + texture2D(uBlurSoftTex, uv + dx).rg
        + texture2D(uBlurSoftTex, uv - dx).rg
        + texture2D(uBlurSoftTex, uv + dy).rg
        + texture2D(uBlurSoftTex, uv - dy).rg) / 6.0;
    }
  }

  if (uListen > 0.0) blurred = mix(blurred, blurredSoft, uListen);

  color = mix(color, uBlobColor1, uAlpha1 * uOpacity1 * blurred.r);
  color = mix(color, uBlobColor2, uAlpha2 * uOpacity2 * blurred.g);

  // Triangular noise (+-1 LSB at amount 1) breaks the 8-bit steps invisibly.
  float ditherNoise = hash21(frag) + hash21(frag + vec2(37.0, 17.0)) - 1.0;
  color += ditherNoise * (uDither / 255.0);

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

type BlobBox = { cx: number; cy: number; hw: number; hh: number };

type Tokens = {
  base: [number, number, number];
  mid: [number, number, number];
  horizon3: [number, number, number];
  midAt: number;
  blob1: BlobBox;
  blob2: BlobBox;
  color1: [number, number, number];
  color2: [number, number, number];
  alpha1: number;
  alpha2: number;
  /** Left-blob alpha multiplier at full listening; 1 leaves the shared boost alone. */
  listenDamp1: number;
  /** CSS blur radius in px after the responsive scale. */
  blur: number;
};

function parseColor(value: string): [number, number, number] {
  const match = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);

  if (!match) return [0, 0, 0];

  return [
    Number(match[1]) / 255,
    Number(match[2]) / 255,
    Number(match[3]) / 255,
  ];
}

/**
 * `width` and `height` are the canvas's CSS box, the same box the CSS blobs'
 * percentages resolve against. window.innerWidth is wider by a classic
 * scrollbar; it sets the blur factor, as 100vw does for the CSS fallback.
 */
function readTokens(width: number, height: number): Tokens {
  const style = getComputedStyle(document.documentElement);
  const num = (name: string, fallback: number): number => {
    const value = Number.parseFloat(style.getPropertyValue(name));

    return Number.isFinite(value) ? value : fallback;
  };
  const box = (blob: 1 | 2): BlobBox => {
    const left = num(`--horizon-blob-${blob}-left`, 0);
    const top = num(`--horizon-blob-${blob}-top`, 0);
    const w = num(`--horizon-blob-${blob}-width`, 50);
    const h = num(`--horizon-blob-${blob}-height`, 50);

    return {
      cx: ((left + w / 2) / 100) * width,
      cy: ((top + h / 2) / 100) * height,
      hw: (w / 200) * width,
      hh: (h / 200) * height,
    };
  };

  return {
    base: parseColor(style.getPropertyValue("--horizon-base")),
    mid: parseColor(style.getPropertyValue("--horizon-mid")),
    horizon3: parseColor(style.getPropertyValue("--horizon-3")),
    midAt: num("--horizon-mid-at", 82) / 100,
    blob1: box(1),
    blob2: box(2),
    color1: parseColor(style.getPropertyValue("--horizon-1")),
    color2: parseColor(style.getPropertyValue("--horizon-2")),
    alpha1: num("--horizon-1-alpha", 0.06),
    alpha2: num("--horizon-2-alpha", 0.06),
    listenDamp1: num("--horizon-1-listen-damp", 1),
    blur: num("--horizon-blob-blur", 180) * glowBlurFactor(window.innerWidth),
  };
}

function compile(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): { shader: WebGLShader | null; error?: string } {
  const shader = gl.createShader(type);

  if (!shader) return { shader: null, error: "Could not create a shader." };

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(shader) ?? "Unknown shader error.";
    gl.deleteShader(shader);
    return { shader: null, error };
  }

  return { shader };
}

type MotionUniforms = {
  drift1: [number, number];
  drift2: [number, number];
  scale1: number;
  scale2: number;
  opacity1: number;
  opacity2: number;
  intensity1: number;
  intensity2: number;
  /** Rest strength, eased towards the night base over the phase fade. */
  base: number;
  /** 0..1 listening swell, for per-blob listen damping. */
  listenAmount: number;
};

/**
 * The breathe period at a listen amount. The shader integrates the phase with
 * its own accumulator, so the period can stretch 6s -> 10s without the phase
 * jumping when the divisor changes.
 */
function effectiveBreathePeriod(
  tuning: HorizonMotionTuning | undefined,
  listening: HorizonListeningTuning | undefined,
  listen: number,
): number {
  const base = Math.max(
    0.001,
    tuning?.breathePeriod ?? DEFAULT_TUNING.breathePeriod,
  );

  if (!listening) return base;

  const amount = Math.min(1, Math.max(0, listen));

  // The shipped listening period is the idle 6s, so this is constant and the
  // accumulator keeps its phase. The floor also keeps a malformed zero from
  // turning the cycle advance into an Infinity/NaN phase.
  return Math.max(0.001, base + (listening.breathePeriod - base) * amount);
}

function motionUniforms(
  motion: HorizonMotionVariant,
  tuning: HorizonMotionTuning | undefined,
  listening: HorizonListeningTuning | undefined,
  listen: number,
  time: number,
  breatheCycle: number,
  width: number,
  height: number,
  nightBlend: number,
  reducedMotion: boolean,
): MotionUniforms {
  const t = { ...DEFAULT_TUNING, ...tuning };
  const listenAmount = listening ? Math.min(1, Math.max(0, listen)) : 0;
  const driftOn = motion === "drift" || motion === "drift-breathe";
  const breatheOn = motion === "breathe" || motion === "drift-breathe";
  const driftPeriod2 = t.driftPeriod * SECOND_BLOB_PERIOD_RATIO;
  const driftDelay2 = -driftPeriod2 * SECOND_BLOB_DELAY_RATIO;

  const travelX = (t.driftTravelX / 100) * width;
  const travelY = (t.driftTravelY / 100) * height;

  const drift1 = driftOn ? alternateProgress(time, t.driftPeriod, 0) : 0;
  const drift2 = driftOn
    ? alternateProgress(time, driftPeriod2, driftDelay2)
    : 0;
  // Blob 2 still runs half a cycle behind. The cycle accumulator (advanced in
  // tick) carries the listening period change, so the pair never jumps.
  const breathe1 = breatheOn ? alternateCycle(breatheCycle) : 0;
  const breathe2 = breatheOn ? alternateCycle(breatheCycle + 0.5) : 0;

  // The listening preset slows and deepens the breath. The scale/depth of the
  // breath itself stay put; only the period (in tick) and the strength swing
  // move, so the swell reads as the same breath taken deeper.
  const amp = listening
    ? t.intensityAmp + (listening.intensityAmp - t.intensityAmp) * listenAmount
    : t.intensityAmp;

  // One envelope per blob, from that blob's own breathe progress, so a blob's
  // strength peaks with its own breath even though the two run half a cycle
  // apart.
  const intensity = (progress: number) =>
    breatheOn
      ? breatheIntensity({
          progress,
          amp,
          nightScale: t.nightIntensityScale,
          nightBlend,
          peak: t.intensityPeak,
          reducedMotion,
        })
      : 1;

  const rest = baseStrength({
    base: t.baseIntensity,
    nightBase: t.nightBaseIntensity,
    nightBlend,
  });
  const boost = listening
    ? 1 + listenAmount * (listening.intensityBoost - 1)
    : 1;

  return {
    drift1: [travelX * drift1, -travelY * drift1],
    drift2: [-travelX * drift2, travelY * drift2],
    scale1: 1 + (t.breatheScale / 100) * breathe1,
    scale2: 1 + (t.breatheScale / 100) * breathe2,
    opacity1: 1 - (t.breatheDepth / 100) * breathe1,
    opacity2: 1 - (t.breatheDepth / 100) * breathe2,
    intensity1: intensity(breathe1),
    intensity2: intensity(breathe2),
    base: rest * boost,
    listenAmount,
  };
}

/**
 * How far the current phase has faded towards Night, 0..1. The CSS layer
 * transitions its own registered property over the existing phase fade, so the
 * shader reads that interpolated number rather than re-deriving the curve (and
 * both renderers damp intensity on the same timeline).
 */
function readNightBlend(element: HTMLElement): number {
  const value = Number.parseFloat(
    getComputedStyle(element).getPropertyValue("--horizon-night-blend"),
  );

  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

/**
 * Soft-focus radius in CSS px, read once when the entrance starts.
 *
 * The prototype animates a registered `--soft-softness` length on the canvas
 * layer; this shader mirrors that value into a uniform with its own clock
 * instead of reading a computed style every frame, so the per-frame cost after
 * the entrance (and on every other route) is zero.
 */
function readSoftRadius(
  element: HTMLElement,
): { radius: number; duration: number; curve: BezierCurve } | null {
  const style = getComputedStyle(element);
  const duration = Number.parseFloat(style.animationDuration) * 1000;
  const radius = Number.parseFloat(style.getPropertyValue("--soft-blur"));

  if (!Number.isFinite(radius) || radius <= 0) return null;
  if (!Number.isFinite(duration) || duration <= 0) return null;

  return {
    radius,
    duration,
    curve: parseTimingFunction(style.animationTimingFunction),
  };
}

/** A CSS cubic-bezier as its two control points, for the shader's own easing. */
type BezierCurve = [number, number, number, number];

const LINEAR: BezierCurve = [0, 0, 1, 1];

const KEYWORD_CURVES: Record<string, BezierCurve> = {
  linear: LINEAR,
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
};

function parseTimingFunction(value: string): BezierCurve {
  const keyword = KEYWORD_CURVES[value.trim()];

  if (keyword) return keyword;

  const match = value.match(
    /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/,
  );

  if (!match) return LINEAR;

  return [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
  ];
}

/** The shipped values, used only if a token is missing from the cascade. */
const CALM_CURVE: BezierCurve = [0.4, 0, 0.2, 1];
const STANDARD_CURVE: BezierCurve = [0.42, 0, 0.58, 1];

/**
 * A timing token, read once at mount. The listening ramp runs on the shader's
 * own clock, but it still uses the site's curves: --ease-calm for the swell and
 * --ease-standard for the reduced-motion crossfade.
 */
function readEasingToken(
  element: HTMLElement,
  name: string,
  fallback: BezierCurve,
): BezierCurve {
  const value = getComputedStyle(element).getPropertyValue(name).trim();

  return value ? parseTimingFunction(value) : fallback;
}

/** y for a given x on a cubic-bezier timing curve (bisection, ~10 steps). */
function bezierProgress(x: number, curve: BezierCurve): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const [p1x, p1y, p2x, p2y] = curve;
  const sample = (t: number, a: number, b: number) =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let low = 0;
  let high = 1;

  for (let i = 0; i < 12; i += 1) {
    const mid = (low + high) / 2;

    if (sample(mid, p1x, p2x) < x) low = mid;
    else high = mid;
  }

  return sample((low + high) / 2, p1y, p2y);
}

type SoftFocus = {
  active: boolean;
  /** Wall clock (performance.now()) the entrance started. */
  start: number;
  duration: number;
  radius: number;
  curve: BezierCurve;
};

const IDLE_SOFT: SoftFocus = {
  active: false,
  start: 0,
  duration: 0,
  radius: 0,
  curve: LINEAR,
};

/**
 * The CSS layer is already animating when the canvas mounts; starting the
 * shader from that animation's clock keeps the two pictures in phase through
 * the 300ms fade.
 */
function readCssMotionOffset(): number {
  const wrapper = document.querySelector<HTMLElement>(".horizon-motion-drift");
  const current = wrapper?.getAnimations()[0]?.currentTime;

  return typeof current === "number" ? current / 1000 : 0;
}

type BlurTexture = {
  texture: WebGLTexture;
  /**
   * The same coverage at the listening preset's blur factor. Null when the
   * shader is mounted without a listening preset. It shares the world box,
   * margin and UV mapping, so the shader can crossfade the two samples.
   */
  softTexture: WebGLTexture | null;
  worldWidth: number;
  worldHeight: number;
  margin: number;
};

/**
 * A real blur probe. Safari exposes `ctx.filter` (or accepts it as a plain
 * expando) but ignores it unless the Canvas Filters feature is enabled, so the
 * read-back check that used to live here passed and produced hard-edged
 * ellipses. Draw a dot, blur it, and look for light where the unblurred dot
 * cannot reach.
 */
let canvasBlurSupport: boolean | null = null;

function supportsCanvasBlur(): boolean {
  if (canvasBlurSupport !== null) return canvasBlurSupport;

  const probe = document.createElement("canvas");

  probe.width = 32;
  probe.height = 32;

  const ctx = probe.getContext("2d");

  if (!ctx) {
    canvasBlurSupport = false;
    return false;
  }

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 32, 32);
  ctx.filter = "blur(4px)";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(15, 15, 2, 2);

  try {
    const [red] = ctx.getImageData(13, 16, 1, 1).data;

    canvasBlurSupport = red > 0;
  } catch {
    canvasBlurSupport = false;
  }

  return canvasBlurSupport;
}

/**
 * Rasterise both ellipses into one blurred RGBA texture: R is blob 1's
 * coverage, G is blob 2's. The canvas blur is the same implementation the CSS
 * filter uses, so the shader gets the exact soft edge instead of an analytic
 * approximation of it.
 */
function buildBlurTexture(
  gl: WebGLRenderingContext,
  tokens: Tokens,
  width: number,
  height: number,
  blurScale = 1,
  withSoft = true,
): BlurTexture | { error: string } {
  if (!supportsCanvasBlur()) {
    return { error: "Canvas blur is not applied by this browser." };
  }

  // Both textures share one world box, sized by the softest margin, so they
  // share the shader's UV scale/offset and can be crossfaded directly.
  const margin = Math.ceil(
    tokens.blur * Math.max(1, blurScale) * TEXTURE_MARGIN_SIGMAS,
  );
  const worldWidth = width + margin * 2;
  const worldHeight = height + margin * 2;
  const canvasWidth = Math.max(8, Math.round(worldWidth * TEXTURE_SCALE));
  const canvasHeight = Math.max(8, Math.round(worldHeight * TEXTURE_SCALE));
  const scaleX = canvasWidth / worldWidth;
  const scaleY = canvasHeight / worldHeight;

  const makeTexture = (blur: number): WebGLTexture | null => {
    const canvas = document.createElement("canvas");

    canvas.width = canvasWidth;
    canvas.height = canvasHeight;

    const ctx = canvas.getContext("2d");

    if (!ctx) return null;

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    ctx.globalCompositeOperation = "lighter";

    const drawBlob = (box: BlobBox, color: string) => {
      ctx.save();
      ctx.filter = `blur(${blur * scaleX}px)`;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(
        (box.cx + margin) * scaleX,
        (box.cy + margin) * scaleY,
        box.hw * scaleX,
        box.hh * scaleY,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();
    };

    drawBlob(tokens.blob1, "#ff0000");
    drawBlob(tokens.blob2, "#00ff00");

    const texture = gl.createTexture();

    if (!texture) return null;

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    return texture;
  };

  const texture = makeTexture(tokens.blur);

  if (!texture) return { error: "Could not create the blur texture." };

  const wantSoft = withSoft && blurScale > 1;
  const softTexture = wantSoft ? makeTexture(tokens.blur * blurScale) : null;

  if (wantSoft && !softTexture) {
    gl.deleteTexture(texture);
    return { error: "Could not create the listening blur texture." };
  }

  return { texture, softTexture, worldWidth, worldHeight, margin };
}

export function HorizonShader({
  motion,
  tuning,
  listening,
  ditherLsb = 1,
  dprCap = 1.5,
  onFallback,
}: {
  motion: HorizonMotionVariant;
  tuning?: HorizonMotionTuning;
  listening?: HorizonListeningTuning;
  ditherLsb?: number;
  dprCap?: number;
  onFallback?: (reason: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const requestFrameRef = useRef<() => void>(() => {});
  const rebuildTextureRef = useRef<() => void>(() => {});
  const paramsRef = useRef({ motion, tuning, listening, ditherLsb, dprCap });

  const start = (): (() => void) | undefined => {
    const canvas = canvasRef.current;
    const layer = layerRef.current;

    if (!canvas || !layer) return;

    // jsdom and very old engines have no WebGL global at all; leave the CSS
    // layer in place silently instead of asking for a context they cannot make.
    if (typeof WebGLRenderingContext === "undefined") return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    });

    if (!gl) {
      onFallback?.("WebGL is not available in this browser.");
      return;
    }

    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SOURCE);
    const program = gl.createProgram();

    if (!vertex.shader || !fragment.shader || !program) {
      onFallback?.(
        vertex.error ??
          fragment.error ??
          "The WebGL program could not be created.",
      );
      return;
    }

    gl.attachShader(program, vertex.shader);
    gl.attachShader(program, fragment.shader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      onFallback?.(
        gl.getProgramInfoLog(program) ??
          "The WebGL program could not be linked.",
      );
      return;
    }

    gl.useProgram(program);

    const buffer = gl.createBuffer();

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const position = gl.getAttribLocation(program, "aPos");

    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = {
      res: uniform("uRes"),
      base: uniform("uBase"),
      mid: uniform("uMid"),
      horizon3: uniform("uHorizon3"),
      midAt: uniform("uMidAt"),
      blurTex: uniform("uBlurTex"),
      blurSoftTex: uniform("uBlurSoftTex"),
      uvScale: uniform("uBlobUvScale"),
      uvOffset: uniform("uBlobUvOffset"),
      color1: uniform("uBlobColor1"),
      color2: uniform("uBlobColor2"),
      alpha1: uniform("uAlpha1"),
      alpha2: uniform("uAlpha2"),
      drift1: uniform("uDrift1"),
      drift2: uniform("uDrift2"),
      scale1: uniform("uScale1"),
      scale2: uniform("uScale2"),
      opacity1: uniform("uOpacity1"),
      opacity2: uniform("uOpacity2"),
      dither: uniform("uDither"),
      listen: uniform("uListen"),
      listenScale: uniform("uListenScale"),
      listenLift: uniform("uListenLift"),
      softUv: uniform("uSoftUv"),
    };

    const root = document.documentElement;
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    /** A drawer covers the whole viewport (narrow): hold frames. Wide throttles. */
    const covered = isAmbientHeld;
    let lastDrawn = 0;
    // The canvas CSS size, refreshed by a ResizeObserver. tick() calls
    // resize() every frame, and reading clientWidth there forced a layout
    // whenever the page had pending style changes (about 21ms at 4x CPU on
    // the first frame of the work drawer opening). Inside the observer
    // callback layout is already clean, so the same read costs nothing.
    // This is the one size every part of the shader reads: the buffer, the
    // coverage texture, the token boxes and the motion uniforms.
    let cssWidth = canvas.clientWidth;
    let cssHeight = canvas.clientHeight;
    let tokens = readTokens(cssWidth, cssHeight);
    let nightBlend = readNightBlend(canvas);
    let soft: SoftFocus = IDLE_SOFT;
    let blurTexture: BlurTexture | null = null;
    let textureTimer: number | null = null;
    let dirty = true;
    let frame = 0;
    let disposed = false;
    let clock = readCssMotionOffset();
    let lastTimestamp: number | null = null;

    const calmCurve = readEasingToken(root, "--ease-calm", CALM_CURVE);
    const standardCurve = readEasingToken(
      root,
      "--ease-standard",
      STANDARD_CURVE,
    );
    const baseBreathePeriod =
      paramsRef.current.tuning?.breathePeriod ?? DEFAULT_TUNING.breathePeriod;

    // The tuner's mutable values are read each frame; the prop is the static
    // fallback when no tuning panel is mounted.
    const currentListening = () =>
      getLiveListeningTuning() ?? paramsRef.current.listening;
    let bakedBlurScale = currentListening()?.blurScale ?? 1;
    let scheduledBlurScale = bakedBlurScale;

    /*
     * The listening swell's 0..1 value. It starts at the current attribute so a
     * remount while music plays does not replay the swell; the observer below
     * retargets it when ListeningSync flips the attribute. A pause mid-ramp
     * retargets from wherever it is, so there is never a jump.
     */
    let listen =
      currentListening() && root.dataset.listening === "true" ? 1 : 0;
    let listenTarget = listen;
    let listenFrom = listen;
    let listenRamp = 1;
    let listenDuration = 1;
    let listenCurve: BezierCurve = calmCurve;

    // The breathe phase is integrated, not derived from absolute time, so the
    // period can stretch from 6s to 10s while the swell runs.
    let breatheCycle = Math.max(0, clock) / baseBreathePeriod;

    /*
     * The softer listening texture is a second full-viewport canvas blur. Most
     * visits never play music, so it is baked on the first data-listening, not
     * on mount; after that it stays cached and is rebuilt with the base
     * texture on resize. Until then the shader samples the base texture for
     * both, which is exact while uListen is 0.
     */
    let softWanted = listen > 0;

    // The CSS size the coverage texture was baked for (see resize below).
    let bakedCssWidth = -1;
    let bakedCssHeight = -1;
    let tokensFresh = false;

    const rebuildTexture = () => {
      tokens = readTokens(cssWidth, cssHeight);

      const blurScale = currentListening()?.blurScale ?? 1;
      const next = buildBlurTexture(
        gl,
        tokens,
        cssWidth,
        cssHeight,
        blurScale,
        softWanted,
      );

      if ("error" in next) {
        onFallback?.(next.error);
        return;
      }

      if (blurTexture) {
        gl.deleteTexture(blurTexture.texture);
        if (blurTexture.softTexture) gl.deleteTexture(blurTexture.softTexture);
      }

      blurTexture = next;
      bakedCssWidth = cssWidth;
      bakedCssHeight = cssHeight;
      bakedBlurScale = blurScale;
      scheduledBlurScale = blurScale;
      // The tokens were read for this very bake; draw() need not read twice.
      tokensFresh = true;
      dirty = true;
    };

    rebuildTextureRef.current = rebuildTexture;

    /**
     * Rebuild the coverage texture after a quiet period. The tuner's blur
     * slider calls this every frame while it moves, so the timer keeps sliding
     * until the drag stops (200ms); a resize keeps its shorter 120ms.
     */
    const scheduleTexture = (delay = 120) => {
      if (textureTimer !== null) window.clearTimeout(textureTimer);

      textureTimer = window.setTimeout(() => {
        textureTimer = null;
        rebuildTexture();
        requestFrame();
      }, delay);
    };

    /**
     * Sets the drawing buffer to the current CSS size. Assigning canvas.width
     * or height clears the buffer to opaque black (the context has alpha:
     * false), so this may only ever run in the same task as a draw: otherwise
     * the compositor can show the cleared buffer for a frame when the window
     * or the scrollbar changes the canvas' size. `tick` (and the init path)
     * call resize() and draw() together for exactly that reason; the resize
     * observers below only ask for a frame, they never resize on their own.
     */
    const resize = () => {
      // The coverage texture is a function of the viewport (the blob boxes are
      // percentages of it and the blur steps with the breakpoint), so it
      // follows the buffer's size, in the same task. A texture baked for an
      // older size stays pinned in pixels while the window moves: the glow
      // lags the layout, then snaps when a debounced rebuild lands.
      if (cssWidth !== bakedCssWidth || cssHeight !== bakedCssHeight) {
        rebuildTexture();
      }

      const dpr = Math.min(
        window.devicePixelRatio || 1,
        paramsRef.current.dprCap,
      );
      const width = Math.max(1, Math.round(cssWidth * dpr));
      const height = Math.max(1, Math.round(cssHeight * dpr));

      if (canvas.width === width && canvas.height === height) return;

      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      dirty = true;
    };

    const draw = () => {
      if (disposed || !blurTexture) return;

      if (dirty) {
        if (!tokensFresh) tokens = readTokens(cssWidth, cssHeight);

        tokensFresh = false;
        nightBlend = readNightBlend(canvas);
        dirty = false;
      }

      const width = canvas.width;
      const height = canvas.height;
      const dpr = width / Math.max(cssWidth, 1);
      const params = paramsRef.current;
      const listeningNow = currentListening();
      const liveBlur = listeningNow?.blurScale ?? 1;

      // The tuner changes the baked coverage texture; debounce the re-bake so a
      // drag never rebuilds it per frame. Only a *new* target resets the timer,
      // otherwise the 200ms would never elapse while the draw loop keeps
      // seeing the same pending value. The geometry and strength uniforms
      // below still update live on every frame.
      if (
        Math.abs(liveBlur - bakedBlurScale) > 0.001 &&
        Math.abs(liveBlur - scheduledBlurScale) > 0.001
      ) {
        scheduledBlurScale = liveBlur;
        scheduleTexture(200);
      }

      const animated = motionUniforms(
        params.motion,
        params.tuning,
        listeningNow,
        listen,
        clock,
        breatheCycle,
        cssWidth,
        cssHeight,
        nightBlend,
        reduceQuery.matches,
      );

      gl.uniform2f(uniforms.res, width, height);
      gl.uniform3fv(uniforms.base, tokens.base);
      gl.uniform3fv(uniforms.mid, tokens.mid);
      gl.uniform3fv(uniforms.horizon3, tokens.horizon3);
      gl.uniform1f(uniforms.midAt, tokens.midAt);
      gl.uniform3fv(uniforms.color1, tokens.color1);
      gl.uniform3fv(uniforms.color2, tokens.color2);
      // Rest strength, then the breathe envelope: both are alpha multipliers,
      // so they compose here exactly as the CSS tint and pulse layer do.
      gl.uniform1f(
        uniforms.alpha1,
        tokens.alpha1 *
          animated.base *
          animated.intensity1 *
          (1 + animated.listenAmount * (tokens.listenDamp1 - 1)),
      );
      gl.uniform1f(
        uniforms.alpha2,
        tokens.alpha2 * animated.base * animated.intensity2,
      );
      // Soft focus: the entrance's radius on the shader's own clock, started
      // once from the CSS animation's signal (see startSoftFocus below). This
      // is a plain timer read, not a style read, so it costs nothing outside
      // the entrance window and nothing at all after it.
      let softPx = 0;

      if (soft.active) {
        const elapsed = performance.now() - soft.start;
        const progress = Math.min(1, Math.max(0, elapsed / soft.duration));

        softPx = soft.radius * (1 - bezierProgress(progress, soft.curve));

        if (progress >= 1) {
          soft.active = false;
          softPx = 0;
        }
      }

      gl.uniform2f(
        uniforms.softUv,
        softPx / blurTexture.worldWidth,
        softPx / blurTexture.worldHeight,
      );
      gl.uniform2f(
        uniforms.uvScale,
        1 / (blurTexture.worldWidth * dpr),
        1 / (blurTexture.worldHeight * dpr),
      );
      gl.uniform2f(
        uniforms.uvOffset,
        blurTexture.margin / blurTexture.worldWidth,
        blurTexture.margin / blurTexture.worldHeight,
      );
      gl.uniform2f(
        uniforms.drift1,
        animated.drift1[0] * dpr,
        animated.drift1[1] * dpr,
      );
      gl.uniform2f(
        uniforms.drift2,
        animated.drift2[0] * dpr,
        animated.drift2[1] * dpr,
      );
      gl.uniform1f(uniforms.scale1, animated.scale1);
      gl.uniform1f(uniforms.scale2, animated.scale2);
      gl.uniform1f(uniforms.opacity1, animated.opacity1);
      gl.uniform1f(uniforms.opacity2, animated.opacity2);
      gl.uniform1f(uniforms.dither, params.ditherLsb);

      // Listening transform, derived from the same 0..1 value as the texture
      // crossfade. The lift is in device pixels because the shader's UVs are.
      // Reduced motion holds the geometry at the ramp's target, so its short
      // ramp is a crossfade of texture and strength only, never a zoom and
      // rise of the full-screen glow.
      const geometry = reduceQuery.matches ? listenTarget : listen;
      const listenScale = listeningNow
        ? 1 + geometry * (listeningNow.blobScale - 1)
        : 1;
      const listenLift = listeningNow
        ? geometry * (listeningNow.blobLift / 100) * cssHeight * dpr
        : 0;

      gl.uniform1f(uniforms.listen, listen);
      gl.uniform1f(uniforms.listenScale, listenScale);
      gl.uniform1f(uniforms.listenLift, listenLift);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, blurTexture.texture);
      gl.uniform1i(uniforms.blurTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(
        gl.TEXTURE_2D,
        blurTexture.softTexture ?? blurTexture.texture,
      );
      gl.uniform1i(uniforms.blurSoftTex, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const advanceListen = (dt: number) => {
      if (listenRamp >= 1) {
        listen = listenTarget;
        return;
      }

      listenRamp = Math.min(1, listenRamp + dt / listenDuration);
      const eased = bezierProgress(listenRamp, listenCurve);

      listen = listenFrom + (listenTarget - listenFrom) * eased;

      if (listenRamp >= 1) listen = listenTarget;
    };

    const tick = (timestamp: number) => {
      frame = 0;

      // Behind an open drawer on a wide viewport the strip is still visible:
      // keep running, at the shared covered frame rate (ambient-hold.ts).
      const throttle = ambientFrameMs();

      if (throttle > 0 && timestamp - lastDrawn < throttle) {
        frame = requestAnimationFrame(tick);
        return;
      }

      lastDrawn = timestamp;

      // Covered by the drawer: hold the frame, the way a hidden tab does. A
      // token change still draws its one frame (requestFrame lets that through
      // even while covered), so a phase switch under the drawer does not leave
      // the strip beside the panel in the old palette.
      const coveredNow = covered();
      // A long gap means the tab was hidden or the loop was idle; the CSS
      // animation was frozen then too, so do not jump any clock.
      const dt =
        lastTimestamp !== null && !coveredNow
          ? Math.min(Math.max((timestamp - lastTimestamp) / 1000, 0), 0.1)
          : 0;

      if (dt > 0) {
        // Reduced motion holds the drift still; only the listening crossfade
        // below advances.
        if (!reduceQuery.matches) clock += dt;

        // Reduced motion freezes the breath entirely; the listening crossfade
        // still advances, but the period/amplitude never change. Under normal
        // motion the cycle integrates the listen-stretched period.
        if (!reduceQuery.matches) {
          breatheCycle +=
            dt /
            effectiveBreathePeriod(
              paramsRef.current.tuning,
              currentListening(),
              listen,
            );
        }

        advanceListen(dt);
      }

      lastTimestamp = coveredNow ? null : timestamp;
      resize();
      draw();

      const ramping = listenRamp < 1;
      const animating =
        !coveredNow &&
        !document.hidden &&
        // The ambient loop runs on its own; under reduced motion it only runs
        // while the listening state is crossfading.
        (ramping ||
          (!reduceQuery.matches && paramsRef.current.motion !== "none"));

      // Keep going while the ambient loop runs; a phase change is one extra
      // frame, not a second loop.
      if (animating) {
        frame = requestAnimationFrame(tick);
      } else {
        lastTimestamp = null;
      }
    };

    const requestFrame = () => {
      // Covered, only a frame something asked for is drawn: a token or
      // parameter change. The ambient loop stays stopped.
      if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
    };

    /**
     * Retarget the listening ramp. The durations are asymmetric by design: a
     * long swell in, a short settle out, so pause feels immediate. Re-basing
     * from the current value is what lets a pause mid-swell reverse without a
     * jump.
     */
    const startListenRamp = (next: number, force = false) => {
      const config = currentListening();

      if (!config) return;
      if (!force && next === listenTarget) return;

      const reduced = reduceQuery.matches;

      listenFrom = listen;
      listenTarget = next;
      listenRamp = 0;

      // Fully covered: nobody sees a ramp, so land on the new state now and
      // draw it once; closing shows it with no catch-up (ambient-hold.ts).
      if (covered()) settleListen();
      listenCurve = reduced ? standardCurve : calmCurve;
      listenDuration = Math.max(
        0.001,
        reduced
          ? config.reducedDuration
          : next > listen
            ? config.inDuration
            : config.outDuration,
      );

      requestFrame();
    };

    /** Jump the listening ramp to its end (a covered page has nothing to ramp). */
    const settleListen = () => {
      if (listenRamp >= 1 && listen === listenTarget) return;

      listen = listenTarget;
      listenRamp = 1;
      dirty = true;
    };

    const syncListen = () => {
      if (!currentListening()) return;

      const next = root.dataset.listening === "true" ? 1 : 0;

      if (next === 1 && !softWanted) {
        softWanted = true;
        rebuildTexture();
      }

      if (next !== listenTarget) startListenRamp(next);
    };

    /*
     * A tuning change must draw even when reduced motion has the ambient loop
     * stopped. The next frame reads the live values and schedules a debounced
     * texture bake if the blur moved.
     */
    const unsubscribeLiveTuning = subscribeLiveListeningTuning(() => {
      requestFrame();
    });

    /**
     * Soft focus: the stylesheet animates `--soft-softness` on this layer for
     * the length of the entrance. Read that animation once — duration, easing
     * and radius — then run the uniform from the shader's own clock. No
     * computed style is read per frame, and after the entrance the uniform is
     * pinned to 0 with no reads at all.
     */
    const beginSoftFocus = (animation?: Animation) => {
      const config = readSoftRadius(layer);

      if (!config) return;

      const elapsed =
        typeof animation?.currentTime === "number" ? animation.currentTime : 0;

      soft = {
        active: true,
        start: performance.now() - elapsed,
        duration: config.duration,
        radius: config.radius,
        curve: config.curve,
      };
      requestFrame();
    };

    const onSoftStart = (event: AnimationEvent) => {
      if (event.animationName !== "entrance-soft-softness") return;
      beginSoftFocus();
    };

    layer.addEventListener("animationstart", onSoftStart);

    // The animation starts at first paint, before this effect runs: pick up a
    // run that is already in flight rather than waiting for a start event.
    for (const animation of layer.getAnimations()) {
      if (
        animation instanceof CSSAnimation &&
        animation.animationName === "entrance-soft-softness"
      ) {
        beginSoftFocus(animation);
      }
    }

    const onFirstFrame = () => {
      // Let the 0-opacity state paint once so the fade has a start value.
      requestAnimationFrame(() => {
        layer.dataset.ready = "true";
        // Once the canvas has faded in over the CSS floor it is fully opaque
        // (alpha: false), so the floor can stop animating. Pausing before the
        // fade ends would show a frozen floor through the blend.
        const fades = layer
          .getAnimations()
          .filter((animation) => animation instanceof CSSTransition)
          .map((animation) => animation.finished.catch(() => {}));

        void Promise.all(fades).then(() => {
          if (!disposed) root.dataset.horizonShaderReady = "true";
        });
      });
    };

    const onAmbientChange = () => {
      // The cover just landed (or the viewport narrowed under it): a ramp that
      // was mid-flight finishes now instead of resuming on close.
      if (covered()) settleListen();
      syncListen();
      dirty = true;
      requestFrame();
    };
    const observer = new MutationObserver(onAmbientChange);
    const unsubscribeHold = subscribeAmbientHold(onAmbientChange);

    observer.observe(root, {
      attributes: true,
      attributeFilter: [
        "data-phase",
        "data-mode",
        "data-phase-switching",
        "data-overlay-open",
        "data-listening",
        "class",
      ],
    });

    const onVisibility = () => {
      if (document.hidden) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        lastTimestamp = null;
        return;
      }

      requestFrame();
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      onFallback?.("The WebGL context was lost.");
    };

    // Covered by a resting drawer, a drag draws nothing anyone sees: the
    // uncover reads the size and draws once (home-cover.ts).
    const onSizeChange = guardHome(() => {
      cssWidth = canvas.clientWidth;
      cssHeight = canvas.clientHeight;
      // The frame resizes and draws together (see resize above); resizing here
      // would clear the buffer a frame before it is repainted. (Drawing here
      // instead, in the observer, was measured: it presents the new size one
      // frame sooner but halves the resize frame rate for no visible gain.)
      requestFrame();
    });
    const sizeObserver = new ResizeObserver(() => onSizeChange());

    const onReducedMotion = () => {
      // A preference flip mid-ramp restarts the remaining distance with the
      // new duration; it never snaps.
      if (listenRamp < 1) startListenRamp(listenTarget, true);
      requestFrame();
    };
    const onResize = onSizeChange;

    rebuildTexture();

    if (!blurTexture) return;

    resize();
    draw();
    onFirstFrame();
    requestFrameRef.current = requestFrame;
    requestFrame();

    sizeObserver.observe(canvas);
    canvas.addEventListener("webglcontextlost", onContextLost);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);
    reduceQuery.addEventListener("change", onReducedMotion);

    return () => {
      disposed = true;
      delete root.dataset.horizonShaderReady;
      requestFrameRef.current = () => {};
      rebuildTextureRef.current = () => {};
      unsubscribeLiveTuning();

      if (frame) cancelAnimationFrame(frame);
      if (textureTimer !== null) window.clearTimeout(textureTimer);

      observer.disconnect();
      unsubscribeHold();
      onSizeChange.dispose();
      sizeObserver.disconnect();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      layer.removeEventListener("animationstart", onSoftStart);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      reduceQuery.removeEventListener("change", onReducedMotion);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex.shader);
      gl.deleteShader(fragment.shader);

      if (blurTexture) {
        gl.deleteTexture(blurTexture.texture);
        if (blurTexture.softTexture) gl.deleteTexture(blurTexture.softTexture);
      }

      // React's dev double-mount runs cleanup between two setups on the same
      // canvas; losing the context there would poison the remount (and a lost
      // context can never be recreated). Only drop it once the canvas is gone.
      const context = gl;

      window.setTimeout(() => {
        if (!canvas.isConnected) {
          context.getExtension("WEBGL_lose_context")?.loseContext();
        }
      }, 0);
    };
  };

  // Creating the context makes the main thread wait for the GPU, which on a
  // first visit is busy drawing the page's own first frames (pf-5lp.67). The CSS
  // floor shows meanwhile, so the shader comes after them.
  useEffect(() => {
    let stop: (() => void) | undefined;
    const cancel = afterFirstPaint(() => {
      stop = start();
    });

    return () => {
      cancel();
      stop?.();
    };
    // Motion params live in paramsRef; the GL context is created once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A parameter change needs a frame; motion needs the running loop.
  useEffect(() => {
    const previous = paramsRef.current;

    paramsRef.current = { motion, tuning, listening, ditherLsb, dprCap };

    // A new blur factor changes the baked listening texture, not just a
    // uniform, so rebuild it once instead of per frame.
    if (previous.listening?.blurScale !== listening?.blurScale) {
      rebuildTextureRef.current();
    }

    requestFrameRef.current();
  }, [motion, tuning, listening, ditherLsb, dprCap]);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 horizon-canvas-layer"
    >
      {/* Carries the phase's night-blend property; see horizon-motion.css. */}
      <canvas
        ref={canvasRef}
        className="horizon-night-scope block h-full w-full"
      />
    </div>
  );
}
