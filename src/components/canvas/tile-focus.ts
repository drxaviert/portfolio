import type { MutableRefObject, RefObject } from "react";
import { adjacentCell, keyboardGlideProgress } from "./keyboard-nav";
import type { Plane } from "./media-types";
import type { TransitionPhase } from "./transition";
import { centrePlaneScroll } from "./wrap";

export type TileFocusEnv = {
  planes: () => Plane[];
  cols: () => number;
  rows: () => number;
  halfX: () => number;
  halfY: () => number;
  containerRef: RefObject<HTMLDivElement | null>;
  scrollRef: MutableRefObject<{ x: number; y: number }>;
  pausedRef: RefObject<boolean>;
  introEnded: () => boolean;
  phase: () => TransitionPhase;
  reduced: () => boolean;
  centrePlane: () => Plane | null;
  panHalt: () => void;
  wake: () => void;
  cancelHoverIntent: () => void;
  markHoverDirty: () => void;
};

/**
 * The keyboard's tile selection, its glide between tiles and the listeners that
 * decide when it starts and ends (pf-h2p.59). Arrow steps use keyboard-nav.ts.
 */
export function createTileFocus(env: TileFocusEnv) {
  /**
   * The keyboard's tile selection. The canvas is one focusable region, so
   * the selection is visual only: the focused plane takes the hover lift,
   * arrows step it, Enter opens it and Escape clears it. A pointer press or
   * pointer move hands the surface back to continuous pan and pointer hover.
   */
  let lastInput: "keyboard" | "pointer" = "pointer";
  let keyboardFocused = false;
  let focusedPlane: Plane | null = null;
  /** The tile a viewer close should focus when the surface takes focus back. */
  let focusCandidate: Plane | null = null;
  /** The 700ms power3.inOut scroll step between adjacent focused tiles. */
  let keyGlide: {
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    startedAt: number;
  } | null = null;

  function setTileFocusAttribute(active: boolean): void {
    const surface = env.containerRef.current;

    if (!surface) return;

    if (active) surface.dataset.tileFocus = "true";
    else delete surface.dataset.tileFocus;
  }

  function dropKeyboardFocus(): void {
    keyboardFocused = false;
    focusedPlane = null;
    keyGlide = null;
    setTileFocusAttribute(false);
  }

  function clearKeyboardFocus(): void {
    if (!keyboardFocused && !focusedPlane && !keyGlide) return;

    dropKeyboardFocus();
    env.markHoverDirty();
    env.wake();
  }

  function focusTileFromCentre(): void {
    if (env.pausedRef.current || !env.introEnded()) return;

    const plane =
      focusCandidate && env.planes().includes(focusCandidate)
        ? focusCandidate
        : env.centrePlane();

    focusCandidate = null;
    if (!plane) return;

    keyboardFocused = true;
    focusedPlane = plane;
    setTileFocusAttribute(true);
    env.cancelHoverIntent();
    env.markHoverDirty();
    env.wake();
  }

  function startKeyGlide(dx: number, dy: number): void {
    if (!focusedPlane) return;

    // Gap cells between clusters hold no plane; step over them.
    let cell = { col: focusedPlane.col, row: focusedPlane.row };
    let next: Plane | null = null;
    const planes = env.planes();
    const cols = env.cols();
    const rows = env.rows();
    for (let step = 0; step < Math.max(cols, rows) && !next; step += 1) {
      cell = adjacentCell(cell, dx, dy, cols, rows);
      next =
        planes.find(
          (plane) => plane.col === cell.col && plane.row === cell.row,
        ) ?? null;
    }

    if (!next) return;

    // The key step owns the scroll while it runs; a held arrow must not add
    // pan velocity on top of it.
    env.panHalt();

    const scroll = env.scrollRef.current;
    const toX = centrePlaneScroll(next.baseX, scroll.x, env.halfX());
    const toY = centrePlaneScroll(next.baseY, scroll.y, env.halfY());

    focusedPlane = next;
    env.markHoverDirty();

    if (env.reduced()) {
      scroll.x = toX;
      scroll.y = toY;
      keyGlide = null;
      env.wake();
      return;
    }

    keyGlide = {
      fromX: scroll.x,
      fromY: scroll.y,
      toX,
      toY,
      startedAt: performance.now(),
    };
    env.wake();
  }

  function updateKeyGlide(now: number): boolean {
    if (!keyGlide) return false;

    const progress = keyboardGlideProgress(keyGlide.startedAt, now);
    env.scrollRef.current.x =
      keyGlide.fromX + (keyGlide.toX - keyGlide.fromX) * progress;
    env.scrollRef.current.y =
      keyGlide.fromY + (keyGlide.toY - keyGlide.fromY) * progress;

    if (progress >= 1) keyGlide = null;

    return true;
  }

  const onSurfacePointerDown = () => {
    clearKeyboardFocus();
  };

  const onSurfaceWheel = () => {
    clearKeyboardFocus();
  };

  const onSurfaceFocus = () => {
    if (lastInput === "keyboard") focusTileFromCentre();
  };

  const onSurfaceBlur = () => {
    clearKeyboardFocus();
  };

  // Capture before usePan's React handler: while a tile is focused, arrows
  // step the selection and Escape clears it. With no tile focused, the same
  // keys fall through to the continuous pan.
  const onGridKeyDown = (event: KeyboardEvent) => {
    if (!keyboardFocused || env.pausedRef.current) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      clearKeyboardFocus();
      return;
    }

    if (
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowRight" &&
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown"
    ) {
      return;
    }

    if (!env.introEnded() || env.phase() !== "idle") return;

    event.preventDefault();
    event.stopPropagation();

    if (event.repeat) return;

    const dx =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const dy = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;

    startKeyGlide(dx, dy);
  };

  // Focus follows the input that asked for it. A Tab focus selects a tile;
  // a click focus leaves the surface in continuous pan.
  const onWindowPointerDown = () => {
    lastInput = "pointer";
  };

  const onWindowKeyDown = (event: KeyboardEvent) => {
    if (
      event.key === "Tab" ||
      event.key === "Enter" ||
      event.key === "Escape" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowRight" ||
      event.key === "ArrowUp" ||
      event.key === "ArrowDown"
    ) {
      lastInput = "keyboard";
    }
  };

  /** A tile is selected, so it takes the lift and Enter opens it. */
  const selected = (): boolean => keyboardFocused && focusedPlane !== null;

  return {
    update: updateKeyGlide,
    clear: clearKeyboardFocus,
    drop: dropKeyboardFocus,
    selected,
    plane: (): Plane | null => focusedPlane,
    gliding: (): boolean => keyGlide !== null,
    /** An open takes over the scroll; the selection itself stays. */
    stopGlide(): void {
      keyGlide = null;
    },
    /** The tile the next focus from the keyboard should land on. */
    candidate: (): Plane | null => focusCandidate,
    setCandidate(plane: Plane | null): void {
      focusCandidate = plane;
    },
    onSurfacePointerDown,
    onSurfaceWheel,
    onSurfaceFocus,
    onSurfaceBlur,
    onGridKeyDown,
    onWindowPointerDown,
    onWindowKeyDown,
  };
}
