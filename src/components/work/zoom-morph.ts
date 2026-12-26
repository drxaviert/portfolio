import {
  coverBox,
  mixView,
  morphKeyframes,
  type Box,
  type View,
} from "./zoom-pose";
import type { MediaManifest } from "@/lib/media-types";
import { readPx } from "@/lib/motion-tokens";

/**
 * A step in place in the case-study lightbox, on screen: one frame that goes from
 * the old picture's size to the new one's while the two change inside it.
 *
 * There is no such frame in the DOM. Each piece has its own, and both draw the
 * same moving one: scaled as a whole until the picture covers it, and clipped to
 * it (zoom-pose.ts). So two edges lie on each other and read as one, no picture is
 * ever stretched, and the new one ends exactly as it rests. Transform, clip-path
 * and opacity only.
 *
 * The one below is at full strength while the one on top fades, so nothing behind
 * them shows through; it lets go when the other covers it.
 */
export type Piece = {
  page: HTMLElement;
  frame: HTMLElement;
  media: MediaManifest;
};

export type Clock = {
  /** The frame's way, and the two pictures' change at the start of it. */
  ms: number;
  ease: string;
  fadeMs: number;
  fadeEase: string;
};

type Move = Piece & { rest: Box; from: View; to: View; run: Animation };

/**
 * The frame's corner at rest, in px (media-zoom.css): --radius-lg, which follows
 * the browser's font size. The token and not the frame, whose own corner is 0
 * while it moves. 12 is the token's value at the default font size.
 */
export const restRadius = () => readPx("--radius-lg") ?? 12;

const boxOf = ({ left, top, width, height }: Box): Box => ({
  left,
  top,
  width,
  height,
});

/** `box` as the page has it: a page may be on its way with a swipe. */
export function onPage(page: HTMLElement, box: Box): Box {
  const { left, top } = page.getBoundingClientRect();
  return { ...boxOf(box), left: box.left - left, top: box.top - top };
}

const whole = (rest: Box): View => ({
  frame: rest,
  picture: rest,
  radius: restRadius(),
});

/** Whether a move ends where its picture rests, whole. */
const goesHome = ({ rest, to }: Move) => to.picture === rest;

const covering = (view: View, media: MediaManifest): View => ({
  ...view,
  picture: coverBox(view.frame, media),
});

export function createMorph() {
  /** By frame. A frame that has arrived is no longer in it. */
  const moves = new Map<HTMLElement, Move>();
  /** By page. */
  const fades = new Map<HTMLElement, Animation>();

  function viewOf(frame: HTMLElement): View | null {
    const move = moves.get(frame);
    const share = move?.run.effect?.getComputedTiming().progress;
    return move && typeof share === "number"
      ? mixView(move.from, move.to, share)
      : null;
  }

  function stop(frame: HTMLElement) {
    moves.get(frame)?.run.cancel();
    moves.delete(frame);
  }

  function move(
    piece: Piece,
    rest: Box,
    from: View,
    to: View,
    timing: KeyframeAnimationOptions,
  ): Animation {
    stop(piece.frame);
    const run = piece.frame.animate(morphKeyframes(rest, from, to), timing);
    moves.set(piece.frame, { ...piece, rest, from, to, run });
    // One that keeps its end pose is still in place of the picture's own.
    if (timing.fill !== "forwards") {
      void run.finished.then(
        () => {
          if (moves.get(piece.frame)?.run === run) moves.delete(piece.frame);
        },
        () => undefined,
      );
    }
    return run;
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
    hold(piece: Piece, { ms, ease }: Clock) {
      const caught = moves.get(piece.frame);
      const now = viewOf(piece.frame);
      only(piece);
      if (!caught || !now || goesHome(caught)) return;
      move(piece, caught.rest, now, whole(caught.rest), {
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
        const timing = { duration: ms, easing: ease };

        runs.push(
          move(from, rest.from, start, covering(end, from.media), timing),
          move(to, rest.to, now.to ?? covering(start, to.media), end, timing),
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
      let flight: Animation | null = null;
      for (const piece of [...moves.values()]) {
        const now = viewOf(piece.frame);
        if (!now) continue;
        const own = piece.frame === current.frame;
        const to = own ? target : covering(target, piece.media);
        const run = move(piece, piece.rest, now, to, timing);
        if (own) flight = run;
      }
      return flight;
    },

    /** Everything to its place at once: a resize moves the places. */
    cancel() {
      only(null);
    },
  };
}
