import { arrowTip, type FamilyFace, type Point } from "./family-faces";
import { BOIL_VARIANTS } from "./annotation-timeline";

/**
 * Seeded hand-drawn geometry. Each stroke has BOIL_VARIANTS slightly
 * different paths; the same seed always gives the same marks, so server and
 * client agree and the boil is repeatable.
 */

function rng(seed: number) {
  let a = seed >>> 0;

  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;

    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string) {
  let h = 2166136261;

  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);

  return h >>> 0;
}

/**
 * Boil amplitude, the one place to tune it (rhythm is BOIL_EVERY_FRAMES at 12fps).
 * 1 was the round-1 strength, which Dat found a bit strong; 0.5 halves it.
 */
export const BOIL_PATH_AMPLITUDE = 0.5;
export const BOIL_LETTER_AMPLITUDE = 0.5;

const f = (n: number) => Math.round(n * 10) / 10;
const pt = (p: Point) => `${f(p.x)} ${f(p.y)}`;

/** A curved shaft: one cubic whose control points bow sideways by `bend`. */
function shaft(face: FamilyFace, variant: number) {
  const r = rng(hash(`${face.id}:shaft:${variant}`));
  const { from, bend } = face.arrow;
  const to = arrowTip(face);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  const j = () => (r() - 0.5) * 26 * BOIL_PATH_AMPLITUDE;
  const side = bend * len;
  const c1 = {
    x: from.x + dx * 0.3 + nx * side + j(),
    y: from.y + dy * 0.3 + ny * side + j(),
  };
  const c2 = {
    x: from.x + dx * 0.72 + nx * side * 0.6 + j(),
    y: from.y + dy * 0.72 + ny * side * 0.6 + j(),
  };
  const start = { x: from.x + j() * 0.5, y: from.y + j() * 0.5 };
  const end = { x: to.x + j() * 0.4, y: to.y + j() * 0.4 };

  return { d: `M${pt(start)} C${pt(c1)} ${pt(c2)} ${pt(end)}`, end, c2 };
}

/** Two-tick arrowhead at the shaft's tip, drawn as one open path. */
function head(face: FamilyFace, variant: number) {
  const r = rng(hash(`${face.id}:head:${variant}`));
  const { end, c2 } = shaft(face, variant);
  const back = Math.atan2(c2.y - end.y, c2.x - end.x);
  const spread = 0.5 + (r() - 0.5) * 0.14 * BOIL_PATH_AMPLITUDE; // ~29deg
  const lenA = 78 + (r() - 0.5) * 22 * BOIL_PATH_AMPLITUDE;
  const lenB = 70 + (r() - 0.5) * 22 * BOIL_PATH_AMPLITUDE;
  const a = {
    x: end.x + Math.cos(back + spread) * lenA,
    y: end.y + Math.sin(back + spread) * lenA,
  };
  const b = {
    x: end.x + Math.cos(back - spread) * lenB,
    y: end.y + Math.sin(back - spread) * lenB,
  };

  return `M${pt(a)} L${pt(end)} L${pt(b)}`;
}

/**
 * A loose loop round the face that overshoots its start, like a quick marker
 * circle: about 1.15 turns, radius drifting, centre sliding a little.
 */
function circle(face: FamilyFace, variant: number) {
  const r = rng(hash(`${face.id}:circle:${variant}`));
  const { cx, cy, rx, ry } = face.face;
  const grow = 1.3;
  const a0 = -2.2 + (r() - 0.5) * 0.5 * BOIL_PATH_AMPLITUDE;
  const turns = 1.15 + r() * 0.06 * BOIL_PATH_AMPLITUDE;
  const steps = 16;
  const pts: Point[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = a0 + t * turns * Math.PI * 2;
    const drift = 1 + t * 0.07 + (r() - 0.5) * 0.06 * BOIL_PATH_AMPLITUDE;

    pts.push({
      x: cx + Math.cos(ang) * rx * grow * drift + t * 10,
      y: cy + Math.sin(ang) * ry * grow * drift - t * 8,
    });
  }

  // Midpoint-quadratic smoothing through the sampled points.
  let d = `M${pt(pts[0])}`;

  for (let i = 1; i < pts.length - 1; i++) {
    const mid = {
      x: (pts[i].x + pts[i + 1].x) / 2,
      y: (pts[i].y + pts[i + 1].y) / 2,
    };

    d += ` Q${pt(pts[i])} ${pt(mid)}`;
  }

  return `${d} L${pt(pts[pts.length - 1])}`;
}

/** Peak letter tilt and lift of the boil. */
export const ROTATE_DEG = 4 * BOIL_LETTER_AMPLITUDE;
export const LIFT_PX = 7 * BOIL_LETTER_AMPLITUDE;

/**
 * Per-letter jitter for one variant. Each letter walks the -1, 0, +1 steps in a
 * different phase, so every letter changes on every variant swap (a bare seeded
 * draw gave letter 0 near-identical values across variants: 0.6, 0.4, 0.2 deg),
 * plus a little noise so it does not look like a metronome.
 */
export function letterJitter(face: FamilyFace, variant: number, amp: number) {
  const r = rng(hash(`${face.id}:jit:${amp}:${variant}`));

  r();
  r();

  return Array.from(face.label, (_, i) => {
    const step = ((variant + i) % BOIL_VARIANTS) - 1;

    return step * amp * 0.8 + (r() - 0.5) * amp * 0.2;
  });
}

export type StrokeSet = {
  shaft: string[];
  head: string[];
  circle: string[];
  /** Per-variant letter rotations in degrees, one per character. */
  rotate: number[][];
  /** Per-variant absolute letter lifts in image px (applied as cumulative dy). */
  lift: number[][];
};

export function strokesFor(face: FamilyFace): StrokeSet {
  const variants = Array.from({ length: BOIL_VARIANTS }, (_, v) => v);

  return {
    shaft: variants.map((v) => shaft(face, v).d),
    head: variants.map((v) => head(face, v)),
    circle: variants.map((v) => circle(face, v)),
    rotate: variants.map((v) => letterJitter(face, v, ROTATE_DEG).map(f)),
    lift: variants.map((v) => letterJitter(face, v, LIFT_PX).map(f)),
  };
}
