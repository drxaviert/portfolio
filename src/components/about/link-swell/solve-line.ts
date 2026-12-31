import { WEIGHT_STEP, type LinkSwellConfig } from "./config";

/**
 * One line of text while its links are open, as pure geometry: where everything
 * rests and how open each letter is goes in, where everything is drawn comes out.
 * Nothing is read back from what was drawn, and nothing here has a memory, so what
 * holds for one pose holds for every frame, whatever the springs are doing.
 */

/** A letter of a link, or a word (or punctuation) between links. */
export type LineItem = {
  left: number;
  width: number;
  /** Link letters only: extra advance at the full weight. */
  heavier?: number;
  /** Link letters only: how much of the width is spacing given to the line. */
  spacing?: number;
  letter: boolean;
};

export type LineGeometry = {
  /** In reading order, left to right. */
  items: LineItem[];
  /** The text column's right edge: nothing is drawn past it. */
  max: number;
};

/** How open one item is, 0 to 1, and the size it opens to. */
export type Swell = { open: number; size: number };

export type SolveOptions = Pick<LinkSwellConfig, "minGap"> & {
  /** wght added when fully open. */
  weight: number;
  /** Letter-spacing when fully open, in px of the resting size. */
  tracking: number;
};

export type LinePose = {
  /** How far each item's left edge is from where it rests. */
  shift: number[];
  scale: number[];
  /** Added wght. */
  weight: number[];
  /** How wide each item is drawn. */
  width: number[];
};

/** Below this a gap is rounding or kerning, not a space. */
const SPACE = 0.5;

const right = (item: LineItem) => item.left + item.width;

/** The space before item `i`; 0 where it is joined to the one before. */
function gapBefore(items: LineItem[], i: number): number {
  const space =
    i > 0 && i < items.length ? items[i].left - right(items[i - 1]) : 0;
  return space > SPACE ? space : 0;
}

/** The empty end of the line, and what its spaces can give. */
function roomIn({ items, max }: LineGeometry, minGap: number) {
  let gaps = 0;
  for (let i = 1; i < items.length; i++) gaps += gapBefore(items, i);
  return {
    end: Math.max(0, max - right(items[items.length - 1])),
    spaces: gaps * (1 - minGap),
  };
}

/**
 * The largest size, up to `size`, that the letters `first` to `last` can have at
 * their full weight with the line making all the room it can. The weight is never
 * traded for size.
 */
export function fitSize(
  line: LineGeometry,
  first: number,
  last: number,
  size: number,
  { minGap, tracking }: SolveOptions,
): number {
  const { end, spaces } = roomIn(line, minGap);
  let rest = 0;
  let open = 0;
  for (const item of line.items.slice(first, last + 1)) {
    rest += item.width;
    open += item.width + (item.heavier ?? 0) - (item.spacing ?? 0) + tracking;
  }
  return Math.min(size, (rest + end + spaces) / open);
}

/**
 * A line starts where it rests and grows to the right, into its own empty end; so
 * its first word never leaves the column's edge. What does not fit there comes out
 * of the spaces, all of them alike and none below `minGap`; and past that the
 * letters stop growing. Each letter takes the room it needs, which moves the next
 * by exactly that much, so letters tile as they do at rest.
 */
export function solveLine(
  line: LineGeometry,
  /** Null for anything that is not a link's letter. */
  swells: (Swell | null)[],
  options: SolveOptions,
): LinePose {
  const { items } = line;
  const pose: LinePose = {
    shift: items.map(() => 0),
    scale: items.map(() => 1),
    weight: items.map(() => 0),
    width: items.map((item) => item.width),
  };
  let grown = 0;

  items.forEach((item, i) => {
    const open = Math.max(0, swells[i]?.open ?? 0);
    if (!item.letter || !open) return;
    pose.scale[i] = 1 + (swells[i]!.size - 1) * open;
    pose.weight[i] =
      Math.round((options.weight * open) / WEIGHT_STEP) * WEIGHT_STEP;
    const heavier = options.weight
      ? ((item.heavier ?? 0) * pose.weight[i]) / options.weight
      : 0;
    const tighter = (options.tracking - (item.spacing ?? 0)) * open;
    pose.width[i] = (item.width + heavier + tighter) * pose.scale[i];
    grown += pose.width[i] - item.width;
  });
  if (!grown) return pose;

  const { end, spaces } = roomIn(line, options.minGap);
  // Two links part-way open on one line can ask for more than there is.
  if (grown > end + spaces + 0.01) {
    const share = Math.max(0, ((end + spaces) / grown) * 0.99);
    return solveLine(
      line,
      swells.map((s) =>
        s && share > 0.001 ? { ...s, open: s.open * share } : null,
      ),
      options,
    );
  }

  const tighten = spaces
    ? (Math.max(0, grown - end) / spaces) * (1 - options.minGap)
    : 0;
  let push = 0;
  items.forEach((item, i) => {
    push -= gapBefore(items, i) * tighten;
    pose.shift[i] = push;
    push += pose.width[i] - item.width;
  });
  return pose;
}
