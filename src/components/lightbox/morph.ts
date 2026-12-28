import {
  clipPose,
  coverBox,
  mixView,
  type Box,
  type Picture,
  type View,
} from "./pose";
import { readPx } from "@/lib/motion-tokens";

/**
 * A step in place in a lightbox, on screen: one frame that goes from
 * the old picture's size to the new one's while the two change inside it.
 *
 * There is no such frame in the DOM. Each piece has its own, and both draw the
 * same moving one: scaled as a whole until the picture covers it, and clipped to
 * it (pose.ts). So two edges lie on each other and read as one, no picture is
 * ever stretched, and the new one ends exactly as it rests. Transform, clip-path
 * and opacity only.
 *
 * One clock moves both pieces and one write per frame draws them, because scale
 * and clip are two halves of one shape and have to reach the screen together.
 * Keyframes cannot promise that: Chrome moves an animated transform at once and
 * rasters each animated clip-path beside it, so under load the clip came frames
 * late and the picture jumped out of its frame (pf-3x9.176). The clock is a Web
 * Animation with nothing in it, for its easing and its end.
 *
 * The one below is at full strength while the one on top fades, so nothing behind
 * them shows through; it lets go when the other covers it.
 */
export type Piece = {
  page: HTMLElement;
  frame: HTMLElement;
  media: Picture;
};

export type Clock = {
  /** The frame's way, and the two pictures' change at the start of it. */
  ms: number;
  ease: string;
  fadeMs: number;
  fadeEase: string;
};

/** A piece's way: where it rests, and the views it goes between. */
type Way = Piece & { rest: Box; from: View; to: View };
type Move = Way & { clock: Animation };

/**
 * The frame's corner at rest, in px: --radius-lg in every lightbox, which follows
 * the browser's font size. The token and not the frame, whose own corner is 0
 * while it moves. 12 is the token's value at the default font size.
 */
export const restRadius = () => readPx("--radius-lg") ?? 12;

/**
 * Screen px per layout px of a page: not 1 inside a css `zoom` (the drawer's
 * --fit). offsetWidth is a whole number, so less than 1px apart is the same.
 */
export function pageZoom(page: HTMLElement): number {
  const { width } = page.getBoundingClientRect();
  return page.offsetWidth > 0 && Math.abs(width - page.offsetWidth) >= 1
    ? width / page.offsetWidth
    : 1;
}

/** `box` as the page has it: a page may be zoomed, or on its way with a swipe. */
export function onPage(page: HTMLElement, box: Box): Box {
  const { left, top } = page.getBoundingClientRect();
  const zoom = pageZoom(page);
  return {
    left: (box.left - left) / zoom,
    top: (box.top - top) / zoom,
    width: box.width / zoom,
    height: box.height / zoom,
  };
}

const whole = (rest: Box): View => ({
  frame: rest,
  picture: rest,
  radius: restRadius(),
});

/** Whether a move ends where its picture rests, whole. */
const goesHome = ({ rest, to }: Move) => to.picture === rest;

/** What a move shows now, by its clock after the easing. One that is over, its end. */
const viewNow = ({ from, to, clock }: Move) =>
  mixView(from, to, clock.effect?.getComputedTiming().progress ?? 1);

function draw(move: Move) {
  const { style } = move.frame;
  const { transform, clipPath } = clipPose(move.rest, viewNow(move));
  // The pose is from the top left corner, wherever the frame's own origin is.
  style.transformOrigin = "0 0";
  style.transform = transform;
  style.clipPath = clipPath;
  // The clip has the corners; the element's own would be scaled.
  style.borderRadius = "0px";
}

function undraw({ style }: HTMLElement) {
  style.transformOrigin = "";
  style.transform = "";
  style.clipPath = "";
  style.borderRadius = "";
}

const covering = (view: View, media: Picture): View => ({
  ...view,
  picture: coverBox(view.frame, media),
});

export function createMorph() {
  /** By frame. A frame that has arrived at its rest is no longer in it. */
  const moves = new Map<HTMLElement, Move>();
  /** By page. */
  const fades = new Map<HTMLElement, Animation>();
  /** The clocks that have not ended. */
  const running = new Set<Animation>();
  let nextDraw = 0;

  function viewOf(frame: HTMLElement): View | null {
    const move = moves.get(frame);
    return move ? viewNow(move) : null;
  }

  function stop(frame: HTMLElement) {
    const clock = moves.get(frame)?.clock;
    if (!clock) return;
    moves.delete(frame);
    undraw(frame);
    if ([...moves.values()].some((move) => move.clock === clock)) return;
    running.delete(clock);
    clock.cancel();
  }

  /** Every moving frame, in one go. */
  function drawAll() {
    cancelAnimationFrame(nextDraw);
    for (const move of moves.values()) draw(move);
    if (running.size > 0) nextDraw = requestAnimationFrame(drawAll);
  }

  /** Sends pieces on their way together, from this frame on. */
  function send(
    ways: Way[],
    timing: KeyframeAnimationOptions,
  ): Animation | null {
    if (ways.length === 0) return null;
    for (const { frame } of ways) stop(frame);

    // On the root: any of the pieces may leave the page before the clock ends.
    const clock = document.documentElement.animate(null, timing);
    for (const way of ways) moves.set(way.frame, { ...way, clock });
    running.add(clock);
    drawAll();

    void clock.finished.then(
      () => {
        running.delete(clock);
        for (const move of [...moves.values()]) {
          if (move.clock !== clock) continue;
          // At rest there is nothing to draw. Any other end is kept until the
          // piece is let go of, or it would show at its own size for a frame.
          if (goesHome(move)) stop(move.frame);
          else draw(move);
        }
      },
      () => undefined, // cancelled
    );
    return clock;
  }

  /** What a page is faded to right now; `fresh` for one that is not fading. */
  function strengthOf(page: HTMLElement, fresh: number) {
    return fades.has(page) ? Number(getComputedStyle(page).opacity) : fresh;
  }

  function fade(
    page: HTMLElement,
    opacity: [number, number] | null,
    timing: KeyframeAnimationOptions = {},
  ) {
    fades.get(page)?.cancel();
    fades.delete(page);
    if (!opacity) return null;
    const run = page.animate(
      opacity.map((value) => ({ opacity: value })),
      timing,
    );
    fades.set(page, run);
    return run;
  }

  /** Every piece but this one is let go of, where it stands. */
  function only(piece: Piece | null) {
    for (const { frame } of [...moves.values()]) {
      if (frame !== piece?.frame) stop(frame);
    }
    for (const page of [...fades.keys()]) fade(page, null);
  }

  return {
    viewOf,

    /** Something is on its way, or keeps the pose it has got to. */
    active: () => moves.size > 0 || fades.size > 0,

    /**
     * The old piece while the new one is not ready: alone and at full strength.
     * Caught on the way to another piece's size, it goes back to its own.
     */
    hold(
      piece: Piece,
      { ms, ease }: Pick<Clock, "ms" | "ease">,
    ): Animation | null {
      const caught = moves.get(piece.frame);
      const now = viewOf(piece.frame);
      only(piece);
      if (!caught || !now || goesHome(caught)) return null;
      return send([{ ...caught, from: now, to: whole(caught.rest) }], {
        duration: ms,
        easing: ease,
      });
    },

    /**
     * The change itself. It starts from the frame that is on screen: `seen`, when
     * a flight has it there, or as far as the last change has got.
     */
    async turn(
      { from, to, top }: { from: Piece; to: Piece; top: Piece },
      { ms, ease, fadeMs, fadeEase }: Clock,
      { seen, still }: { seen?: View | null; still: boolean },
    ): Promise<void> {
      const strength = {
        from: strengthOf(from.page, 1),
        to: strengthOf(to.page, to === top ? 0 : 1),
      };
      const runs: (Animation | null)[] = [];

      if (still) {
        // Reduced motion: each stands where it rests, so both fade.
        const timing = { duration: fadeMs, fill: "forwards" } as const;
        runs.push(
          fade(to.page, [strength.to, 1], { ...timing, easing: fadeEase }),
          fade(from.page, [strength.from, 0], { ...timing, easing: ease }),
        );
      } else {
        const now = {
          from: viewOf(from.frame) ?? seen,
          to: viewOf(to.frame),
        };
        const restOf = ({ page, frame }: Piece) =>
          moves.get(frame)?.rest ?? onPage(page, frame.getBoundingClientRect());
        const rest = { from: restOf(from), to: restOf(to) };
        const start = now.from ?? whole(rest.from);
        const end = whole(rest.to);

        runs.push(
          send(
            [
              {
                ...from,
                rest: rest.from,
                from: start,
                to: covering(end, from.media),
              },
              {
                ...to,
                rest: rest.to,
                from: now.to ?? covering(start, to.media),
                to: end,
              },
            ],
            { duration: ms, easing: ease },
          ),
        );

        if (to === top) {
          runs.push(
            fade(to.page, [strength.to, 1], {
              duration: fadeMs,
              easing: fadeEase,
            }),
            // Under a picture that covers it by then. It shows only where that
            // one has nothing to draw: a missing file, a see-through picture.
            fade(from.page, [1, 0], {
              delay: fadeMs,
              duration: Math.max(ms - fadeMs, 1),
              fill: "both",
            }),
          );
        } else {
          runs.push(
            fade(to.page, null),
            fade(from.page, [strength.from, 0], {
              duration: fadeMs,
              easing: fadeEase,
              fill: "forwards",
            }),
          );
        }
      }

      await Promise.allSettled(runs.map((run) => run?.finished));
    },

    /** The change is over, or a finger takes the piece: its frame may finish. */
    release(piece: Piece | null) {
      only(piece);
    },

    /**
     * Home from the middle of a change: every picture still on screen goes to the
     * thumbnail in the one frame. `target` is the current piece's view of it.
     */
    home(
      current: Piece,
      target: View,
      timing: KeyframeAnimationOptions,
    ): Animation | null {
      if (!moves.has(current.frame)) return null;
      return send(
        [...moves.values()].map((move) => ({
          ...move,
          from: viewNow(move),
          to:
            move.frame === current.frame
              ? target
              : covering(target, move.media),
        })),
        timing,
      );
    },

    /** Everything to its place at once: a resize moves the places. */
    cancel() {
      only(null);
    },
  };
}
