import {
  createEdge,
  GLIDE_MAX_STEP_S,
  isEdgeAtRest,
  stepEdge,
  type GlideEdge,
  type GlideSpring,
} from "@/components/home/glide-spring";
import { REACH, type LinkSwellConfig } from "./config";

/**
 * One link opening and closing, letter by letter. A front runs out from the letter
 * the cursor came in on, both ways in reading order, and back in when it leaves;
 * each letter is a spring that follows what the front asks of it. The front can
 * turn round or start again anywhere: letters go on from where they are.
 */
export type Wave = {
  /** Where each letter's centre is along the link (px), in reading order. */
  places: number[];
  letters: GlideEdge[];
  open: boolean;
  /** Where the front started, or is heading back to. */
  origin: number;
  /** How far out the front is, edge included. */
  front: number;
  /** How far out it goes. */
  far: number;
  /** Where the letters were when it last turned: it never moves one the wrong way. */
  held: number[];
};

type WaveOptions = Pick<LinkSwellConfig, "spread" | "spring"> & {
  /** In px, resolved from the config's em. */
  softness: number;
  em: number;
};

/** A letter this open is as good as shut, or fully open: nothing left to see. */
const REST = 0.002;
const REST_VELOCITY = 0.05;

/** A longer frame than this is a stall: go on from where it was. */
const MAX_FRAME_S = 0.1;

/**
 * A spring step of any length: stepEdge stops at one 30th of a second, which on a
 * slow page would play the wave in slow motion.
 */
export function advance(
  edge: GlideEdge,
  target: number,
  dt: number,
  spring: GlideSpring,
): GlideEdge {
  for (
    let left = Math.min(dt, MAX_FRAME_S);
    left > 0;
    left -= GLIDE_MAX_STEP_S
  ) {
    edge = stepEdge(edge, target, left, spring);
  }
  return edge;
}

/** 0 to 1, level at both ends. */
export function smoothstep(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

export function createWave(places: number[]): Wave {
  return {
    places,
    letters: places.map(() => createEdge(0)),
    open: false,
    origin: 0,
    front: 0,
    far: 0,
    held: places.map(() => 0),
  };
}

/** Starts the front at a letter. What is already open stays as it is. */
export function openWave(wave: Wave, letter: number) {
  wave.open = true;
  wave.origin = wave.places[letter];
  wave.front = 0;
  wave.far = Math.max(
    ...wave.places.map((place) => Math.abs(place - wave.origin)),
  );
  wave.held = wave.letters.map((edge) => edge.position);
}

/** Sends the front back to a letter, from the farthest one that is open. */
export function closeWave(wave: Wave, letter: number, softness: number) {
  wave.open = false;
  wave.origin = wave.places[letter];
  wave.far = 0;
  wave.places.forEach((place, i) => {
    if (wave.letters[i].position > REST) {
      wave.far = Math.max(wave.far, Math.abs(place - wave.origin));
    }
  });
  wave.front = wave.far + softness;
  wave.held = wave.letters.map((edge) => edge.position);
}

/** Moves the wave on by `dt` seconds. Returns whether it is still moving. */
export function stepWave(wave: Wave, dt: number, options: WaveOptions) {
  const { open, origin, places, held } = wave;
  const softness = Math.max(options.softness, 1);
  const length = wave.far + softness;
  // Longer links take longer, but by the root: a name twice as long is not twice
  // as slow.
  const seconds =
    options.spread * Math.sqrt(Math.max(1, wave.far / options.em) / REACH);
  const travel = (length / Math.max(seconds, 0.01)) * Math.min(dt, MAX_FRAME_S);
  wave.front = open
    ? Math.min(length, wave.front + travel)
    : Math.max(0, wave.front - travel);
  let moving = open ? wave.front < length : wave.front > 0;

  wave.letters = wave.letters.map((edge, i) => {
    const reached = smoothstep(
      (wave.front - Math.abs(places[i] - origin)) / softness,
    );
    const target = open
      ? Math.max(held[i], reached)
      : Math.min(held[i], reached);
    const next = advance(edge, target, dt, options.spring);
    if (isEdgeAtRest(next, target, REST, REST_VELOCITY)) {
      return createEdge(target);
    }
    moving = true;
    return next;
  });
  return moving;
}

export function isShut(wave: Wave): boolean {
  return !wave.open && wave.letters.every((edge) => edge.position === 0);
}
