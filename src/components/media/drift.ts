/**
 * Where each media block rests and how fast it may drift (drift.css, option B of
 * pf-3x9.165). Pure geometry: layout boxes in, numbers out, run on mount and on
 * resize. All lengths are layout px in the scroller's own space, and speeds are
 * shares of the scroll: at 0.1 a block moves 10% faster than the page.
 *
 * Faster, never slower. Blocks above the reader's eye move up and away from the
 * ones below, so a gap opens; a slower block would close it, and a gap is 24px.
 */
export type DriftBox = {
  top: number;
  height: number;
  left: number;
  width: number;
  /** The speed it would like; 0 for text and anything else that holds still. */
  speed: number;
  /** The line it shares with row-mates, which must come to rest together. */
  line?: { top: number; height: number };
};

export type DriftPose = { rest: number; speed: number };

/** Speeds by depth. Far holds still, so the others have something to pass. */
export const DEPTH = { far: 0, mid: 0.07, near: 0.12 } as const;

/** What is left of a gap at its tightest. */
const MIN_GAP = 8;

/** A block shows once this share of it is on screen; less is a sliver. */
const SHOWS = 0.15;

/** Boxes further apart sideways than this are in different columns. */
const OVERLAP = 1;

/**
 * The scroll position at which a block sits exactly where it was laid out. Blocks
 * that show at the top of the page rest at 0 and those that show at its end rest at
 * `max`, so neither limit has a displaced block; the ones between are spread
 * evenly. Null for a block that shows at both: it has nowhere to go.
 */
export function restAt(
  { top, height }: { top: number; height: number },
  view: number,
  max: number,
): number | null {
  const sliver = height * SHOWS;
  /** How far it is from showing at the top of the page, and at the end. */
  const below = top + sliver - view;
  const above = max - (top + height - sliver);

  if (below <= 0 && above <= 0) return null;
  if (below <= 0) return 0;
  if (above <= 0) return max;

  return (max * below) / (below + above);
}

const offset = ({ rest, speed }: DriftPose, scroll: number) =>
  speed * (rest - scroll);

/** Every pair with one above the other in the same column, upper one first. */
function stackedPairs(boxes: DriftBox[]): [number, number][] {
  const pairs: [number, number][] = [];

  boxes.forEach((upper, a) => {
    boxes.forEach((lower, b) => {
      const shared =
        Math.min(upper.left + upper.width, lower.left + lower.width) -
        Math.max(upper.left, lower.left);

      if (shared > OVERLAP && lower.top >= upper.top + upper.height - OVERLAP) {
        pairs.push([a, b]);
      }
    });
  });

  return pairs;
}

/**
 * Rest and speed for every box. A speed is cut back until no gap to a neighbour
 * or to text drops under MIN_GAP at any scroll position that shows both.
 */
export function solveDrift(
  boxes: DriftBox[],
  view: number,
  max: number,
): DriftPose[] {
  const poses = boxes.map((box): DriftPose => {
    const rest = restAt(box.line ?? box, view, max);

    return rest === null || max <= 0
      ? { rest: 0, speed: 0 }
      : { rest, speed: box.speed };
  });
  const pairs = stackedPairs(boxes);

  for (let pass = 0; pass < 24; pass += 1) {
    let settled = true;

    for (const [a, b] of pairs) {
      const upper = boxes[a];
      const lower = boxes[b];
      const bottom = upper.top + upper.height;
      const gap = lower.top - bottom;
      const floor = Math.min(gap, MIN_GAP);
      // Both on screen, with room for how far they are displaced.
      const start = Math.max(0, lower.top - view - 0.2 * view);
      const end = Math.min(max, bottom + 0.2 * view);
      if (end < start) continue;

      const least = Math.min(
        ...[start, end].map(
          (at) => gap + offset(poses[b], at) - offset(poses[a], at),
        ),
      );
      if (least >= floor - 0.01) continue;

      const keep = (gap - floor) / (gap - least);
      poses[a].speed *= keep;
      poses[b].speed *= keep;
      settled = false;
    }

    if (settled) break;
  }

  return poses;
}

/* --------------------------------------------------------------- the page -- */

const FIGURES = ".wd-prose-case .wd-fig, .about-photo .wd-fig";
const TEXT =
  ".wd-reader-back-row, .wd-page-header, .wd-projnav, .about-text, .wd-h2, .wd-note";

type Measured = {
  figure: HTMLElement;
  box: DriftBox;
};

export type DriftPlan = {
  figure: HTMLElement;
  pose: DriftPose;
  reach: number;
}[];

/** Layout position, transforms ignored: a drifting or entering block reads true. */
function layoutBox(element: HTMLElement) {
  let top = 0;
  let left = 0;

  for (
    let node: HTMLElement | null = element;
    node;
    node = node.offsetParent as HTMLElement | null
  ) {
    top += node.offsetTop;
    left += node.offsetLeft;
  }

  return {
    top,
    left,
    width: element.offsetWidth,
    height: element.offsetHeight,
  };
}

/**
 * Side-by-side pieces take different depths by their column, so a column moves as
 * one and only the space between columns changes; a lone piece takes the middle.
 */
function depthAt(column: number, columns: number): number {
  if (columns < 2) return DEPTH.mid;
  if (columns === 2) return [DEPTH.far, DEPTH.near][column];

  return [DEPTH.mid, DEPTH.near, DEPTH.far][column % 3];
}

/** Layout reads only. */
export function measureDrift(scroller: HTMLElement): DriftPlan {
  const origin = layoutBox(scroller);
  const place = (element: HTMLElement) => {
    const box = layoutBox(element);

    return { ...box, top: box.top - origin.top, left: box.left - origin.left };
  };
  const shown = (selector: string) =>
    [...scroller.querySelectorAll<HTMLElement>(selector)].filter(
      (element) => element.offsetHeight > 0,
    );

  const figures = shown(FIGURES).map((figure): Measured => ({
    figure,
    box: { ...place(figure), speed: 0 },
  }));
  const wide = figures.some(({ box }) =>
    figures.some(
      ({ box: other }) =>
        other !== box &&
        other.top < box.top + box.height &&
        box.top < other.top + other.height,
    ),
  );

  if (wide) {
    for (const { figure, box } of figures) {
      const row = figure.closest(".wd-fig-row");
      const mates = figures
        .filter((one) => row && one.figure.closest(".wd-fig-row") === row)
        .map((one) => one.box);
      const lefts = [...new Set(mates.map(({ left }) => left))].sort(
        (a, b) => a - b,
      );
      const line = mates.filter(({ top }) => top === box.top);

      box.speed = depthAt(lefts.indexOf(box.left), lefts.length);
      if (line.length > 1) {
        box.line = {
          top: box.top,
          height: Math.max(...line.map(({ height }) => height)),
        };
      }
    }
  } else {
    // One column (a phone, or a page of one piece): nothing is ever beside
    // anything, so the depths take turns down the page.
    [...figures]
      .sort((a, b) => a.box.top - b.box.top)
      .forEach(({ box }, i) => {
        box.speed = i % 2 ? DEPTH.far : DEPTH.near;
      });
  }

  const text = shown(TEXT).map((element) => ({ ...place(element), speed: 0 }));
  const view = scroller.clientHeight;
  const max = scroller.scrollHeight - view;
  const poses = solveDrift(
    [...figures.map(({ box }) => box), ...text],
    view,
    max,
  );

  return figures.map(({ figure, box }, i) => ({
    figure,
    pose: poses[i],
    reach: Math.ceil(1.2 * view + box.height),
  }));
}

/** DOM writes only. */
export function writeDrift(plan: DriftPlan): void {
  for (const { figure, pose, reach } of plan) {
    figure.style.setProperty("--drift-rest", `${pose.rest.toFixed(1)}px`);
    figure.style.setProperty("--drift-reach", `${reach}px`);
    figure.style.setProperty("--drift-speed", pose.speed.toFixed(4));
    for (const child of figure.children) {
      child.toggleAttribute("data-drift", pose.speed > 0);
    }
  }
}

export function clearDrift(scroller: HTMLElement): void {
  for (const child of scroller.querySelectorAll("[data-drift]")) {
    child.removeAttribute("data-drift");
  }
}
