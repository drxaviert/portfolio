import {
  stripPages,
  updateStrip,
  type Strip,
  type StripAction,
  type StripPage,
} from "@/components/canvas/viewer-swipe";

/**
 * A step in place (arrow keys, the dots) in the case-study lightbox, as data:
 * the old piece gives way to the new one where it stands. How that looks is
 * media-zoom.css (`data-turn`); the swipe is the strip's own motion and has no
 * part in this.
 *
 * Two frames at most are ever in it. The strip already holds the new piece as
 * its current one, so the dots, the keys and a close act on the piece the reader
 * asked for; the turn holds the one that is still on screen.
 */
export type Turn = {
  /** The piece that gives way. It keeps its frame, and so its picture. */
  from: StripPage;
  /** Which way the pieces move: 1 is on (to the left), -1 is back. */
  by: -1 | 1;
  /** The new piece can be drawn, and the two change. Until then the old holds. */
  shown: boolean;
  /** The frame that lies over the other. A turn that is reversed keeps it. */
  top: number;
};

export type ZoomStage = { strip: Strip; turn: Turn | null };

export type StageAction =
  | StripAction
  /** `seen`: what is on screen is the current piece, not the one before it. */
  | { type: "turn"; by: -1 | 1; seen: boolean }
  /** The new piece is ready to be drawn. */
  | { type: "show" }
  /** Back to the piece that was giving way. */
  | { type: "undo" }
  | { type: "over" };

/** Every mounted frame, in the strip's order: a frame never changes places. */
export function stagePages({ strip, turn }: ZoomStage): StripPage[] {
  if (!turn || strip.pages.some((page) => page.id === turn.from.id)) {
    return strip.pages;
  }
  return [...strip.pages, turn.from].sort((a, b) => a.place - b.place);
}

/** What a frame does in the turn; nothing outside one. */
export function turnRole(
  { strip, turn }: ZoomStage,
  page: StripPage,
): "wait" | "in" | "hold" | "out" | undefined {
  if (!turn) return undefined;
  if (page.id === strip.current.id) return turn.shown ? "in" : "wait";
  if (page.id === turn.from.id) return turn.shown ? "out" : "hold";
  return undefined;
}

/** The strip at rest on `current`, which may be any mounted frame. */
function restOn(
  stage: ZoomStage,
  current: StripPage,
  count: number,
): ZoomStage["strip"] {
  const { strip } = stage;

  return {
    ...strip,
    current,
    leaving: null,
    moving: false,
    visited: true,
    pages: stripPages(stagePages(stage), current, {
      count,
      neighbours: strip.neighbours,
      loop: strip.loop,
    }),
  };
}

function undo(stage: ZoomStage, count: number): ZoomStage {
  const { strip, turn } = stage;
  if (!turn) return stage;

  return {
    strip: restOn(stage, turn.from, count),
    // A new piece that was never drawn has nothing to fade.
    turn: turn.shown
      ? {
          from: strip.current,
          by: turn.by === 1 ? -1 : 1,
          shown: true,
          top: turn.top,
        }
      : null,
  };
}

export function updateStage(
  stage: ZoomStage,
  action: StageAction,
  count: number,
): ZoomStage {
  const { strip, turn } = stage;

  switch (action.type) {
    case "turn": {
      const pages = stagePages(stage);
      // The frame a swipe would bring in: a mounted one, or a new one.
      const next = updateStrip(
        { ...strip, pages },
        { type: "commit", by: action.by },
        count,
      ).current;
      if (next.id === strip.current.id) return stage;
      // Back to the piece that is still leaving: the two change direction.
      if (next.id === turn?.from.id) return undo(stage, count);

      return {
        strip: restOn(stage, next, count),
        turn: {
          // A step during a turn: the piece that shows the most gives way, the
          // other is dropped. So steps never queue and frames never pile up.
          from: turn && !action.seen ? turn.from : strip.current,
          by: action.by,
          shown: false,
          top: next.id,
        },
      };
    }
    case "show":
      return turn && !turn.shown
        ? { strip, turn: { ...turn, shown: true } }
        : stage;
    case "undo":
      return undo(stage, count);
    case "over":
      return turn ? { strip, turn: null } : stage;
    default: {
      // With the leaving piece in it, or a neighbour would get a second frame.
      const whole = { ...strip, pages: stagePages(stage) };
      const next = updateStrip(whole, action, count);
      if (next === whole) return stage;
      // Neighbours coming in and a spring coming to rest leave a turn alone;
      // anything that takes the strip elsewhere ends it.
      const goesOn = action.type === "neighbours" || action.type === "settle";
      return { strip: next, turn: goesOn ? turn : null };
    }
  }
}
