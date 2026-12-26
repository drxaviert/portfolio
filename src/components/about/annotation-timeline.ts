/**
 * Pure maths for the family-photo annotations: the 12fps clock, the draw-on
 * and draw-off stroke offsets, the boil variant cycle and the per-face state
 * machine. No DOM, no React, so every number here is unit-tested.
 *
 * Strokes use `pathLength="1"` and `stroke-dasharray="1 1"`:
 *   offset  1 -> hidden, 0 -> fully drawn   (draw-on: the tip travels out)
 *   offset  0 -> fully drawn, -1 -> hidden  (draw-off: the start travels out)
 * so the exit is its own motion, not the entrance played backwards.
 */

/** Strokes move on twelve steps a second, the editorial look (ADR 0005). */
export const ANNOTATION_FPS = 12;
/** Frames each hand-drawn variant holds: three is 250ms. */
export const BOIL_EVERY_FRAMES = 3;
/** Seeded hand-drawn variants per stroke. */
export const BOIL_VARIANTS = 3;

export const FRAME_MS = 1000 / ANNOTATION_FPS;

export type StrokeName = "shaft" | "head" | "circle";
export const STROKES: readonly StrokeName[] = ["shaft", "head", "circle"];

/** [startFrame, lengthInFrames] of each stroke. Order is shaft, head, circle. */
type Span = readonly [start: number, length: number];

export const DRAW_ON: Record<StrokeName, Span> = {
  shaft: [0, 3],
  head: [3, 1],
  circle: [4, 3],
};
/** Letters start while the circle is still going, one per frame. */
export const LETTERS_ON_START = 4;

export const DRAW_OFF: Record<StrokeName, Span> = {
  shaft: [0, 2],
  head: [2, 1],
  circle: [3, 2],
};
/** Letters drop out one per frame from the first erase frame. */
export const LETTERS_OFF_START = 0;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Whole frames elapsed since `startMs`; the 12fps quantiser. */
export function frameAt(nowMs: number, startMs: number, fps = ANNOTATION_FPS) {
  return Math.max(0, Math.floor(((nowMs - startMs) / 1000) * fps + 1e-9));
}

/** Which seeded variant is on screen at a global frame. */
export function variantAt(
  frame: number,
  every = BOIL_EVERY_FRAMES,
  count = BOIL_VARIANTS,
) {
  return Math.floor(Math.max(0, frame) / every) % count;
}

/** Share of a stroke that has been laid down once `frame` has been shown. */
function progress([start, length]: Span, frame: number) {
  return clamp01((frame - start + 1) / length);
}

/** Dashoffset while drawing on: 1 (hidden) to 0 (drawn). */
export function drawOnOffset(stroke: StrokeName, frame: number) {
  return 1 - progress(DRAW_ON[stroke], frame);
}

/** Dashoffset while drawing off: 0 (drawn) to -1 (hidden). Never positive. */
export function drawOffOffset(stroke: StrokeName, frame: number) {
  const p = progress(DRAW_OFF[stroke], frame);

  return p === 0 ? 0 : -p;
}

export function lettersOnVisible(frame: number, letterCount: number) {
  return Math.min(letterCount, Math.max(0, frame - LETTERS_ON_START + 1));
}

export function lettersOffVisible(frame: number, letterCount: number) {
  return Math.max(0, letterCount - Math.max(0, frame - LETTERS_OFF_START + 1));
}

/** Frames until the draw-on is complete for a label of `letterCount`. */
export function onFrames(letterCount: number) {
  const strokes = Math.max(
    ...STROKES.map((s) => DRAW_ON[s][0] + DRAW_ON[s][1]),
  );

  return Math.max(strokes, LETTERS_ON_START + letterCount);
}

export function offFrames(letterCount: number) {
  const strokes = Math.max(
    ...STROKES.map((s) => DRAW_OFF[s][0] + DRAW_OFF[s][1]),
  );

  return Math.max(strokes, LETTERS_OFF_START + letterCount);
}

export type Phase = "idle" | "drawing" | "holding" | "erasing";

export type FaceState = {
  phase: Phase;
  /** Frames shown so far in the current phase (0 = first frame of it). */
  frame: number;
};

export const IDLE: FaceState = { phase: "idle", frame: 0 };

/**
 * Re-entering mid-erase resumes drawing from the matching amount of ink:
 * `eraseFrame` frames into the exit leaves (1 - e/off) of the entrance undone.
 */
export function resumeDrawFrame(eraseFrame: number, letterCount: number) {
  const on = onFrames(letterCount);
  const off = offFrames(letterCount);
  const left = 1 - clamp01((eraseFrame + 1) / off);

  return Math.max(0, Math.round(left * on) - 1);
}

/** Leaving mid-draw starts the exit at the matching point of the erase. */
export function startEraseFrame(drawFrame: number, letterCount: number) {
  const on = onFrames(letterCount);
  const off = offFrames(letterCount);
  const done = clamp01((drawFrame + 1) / on);

  return Math.min(off - 1, Math.max(0, Math.round((1 - done) * off)));
}

/** One 12fps tick of the per-face state machine. */
export function advance(
  state: FaceState,
  hovered: boolean,
  letterCount: number,
): FaceState {
  const on = onFrames(letterCount);
  const off = offFrames(letterCount);

  switch (state.phase) {
    case "idle":
      return hovered ? { phase: "drawing", frame: 0 } : state;
    case "drawing":
      if (!hovered) {
        return {
          phase: "erasing",
          frame: startEraseFrame(state.frame, letterCount),
        };
      }

      return state.frame + 1 >= on
        ? { phase: "holding", frame: 0 }
        : { phase: "drawing", frame: state.frame + 1 };
    case "holding":
      return hovered
        ? { phase: "holding", frame: state.frame + 1 }
        : { phase: "erasing", frame: 0 };
    case "erasing":
      if (hovered) {
        return {
          phase: "drawing",
          frame: resumeDrawFrame(state.frame, letterCount),
        };
      }

      return state.frame + 1 >= off
        ? IDLE
        : { phase: "erasing", frame: state.frame + 1 };
  }
}

export type Pose = {
  visible: boolean;
  offsets: Record<StrokeName, number>;
  /** Letters shown as a [from, to) range: drawing fills 0..n, erasing drops from the front. */
  letters: readonly [from: number, to: number];
};

/** What is on screen for a state: dashoffsets and how many letters show. */
export function poseOf(state: FaceState, letterCount: number): Pose {
  const full: Pose = {
    visible: true,
    offsets: { shaft: 0, head: 0, circle: 0 },
    letters: [0, letterCount],
  };

  switch (state.phase) {
    case "idle":
      return {
        visible: false,
        offsets: { shaft: 1, head: 1, circle: 1 },
        letters: [0, 0],
      };
    case "holding":
      return full;
    case "drawing":
      return {
        visible: true,
        offsets: {
          shaft: drawOnOffset("shaft", state.frame),
          head: drawOnOffset("head", state.frame),
          circle: drawOnOffset("circle", state.frame),
        },
        letters: [0, lettersOnVisible(state.frame, letterCount)],
      };
    case "erasing":
      return {
        visible: true,
        offsets: {
          shaft: drawOffOffset("shaft", state.frame),
          head: drawOffOffset("head", state.frame),
          circle: drawOffOffset("circle", state.frame),
        },
        letters: [
          letterCount - lettersOffVisible(state.frame, letterCount),
          letterCount,
        ],
      };
  }
}
