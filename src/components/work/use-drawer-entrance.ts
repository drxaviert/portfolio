"use client";

import { useLayoutEffect, type RefObject } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";

type DrawerEntrance = {
  /**
   * Plays the entrance once per landing. Never called under reduced motion.
   * `inFlight` is true when it is armed as the drawer starts opening (the panel
   * is still scaled), false once the drawer has landed.
   */
  play: (root: HTMLElement, inFlight: boolean) => void;
  /** Runs on every observation of `open`, entrance or not (measuring). */
  onOpen?: (root: HTMLElement) => void;
  /** The drawer has closed or the view is going: undo what `play` set. */
  reset: (root: HTMLElement) => void;
  /**
   * The drawer starts to close. The entrance plays on, so `reset` waits; anything
   * else the view shows (a hover preview) goes now.
   */
  onClosing?: () => void;
  /**
   * Whether a view that mounts while the drawer is already open and was not
   * brought in by a swap (a direct load, a soft open) plays. A view that a
   * swap mounted always plays.
   */
  playOnRest: boolean;
  /**
   * Also play when the bundle came so late that the server's markup is already
   * showing. For an entrance that touches only what is off screen
   * (scroll-reveal-box.tsx); any other would play over what is being read.
   */
  playLate?: boolean;
};

/**
 * One trigger for every drawer view's entrance: `/work`'s rows and the section
 * panels share it. The entrance rides the layer's `data-phase`: it is armed at
 * `opening` (the panel is still growing) or, for a view that arrives later, at
 * `open`, the drawer landing. A view can also arrive inside a drawer that has already
 * landed (Play to Work, a study back to the index); the shell marks that view
 * with `data-enter` for the length of its crossfade, and the mount plays the
 * entrance then. Reading only the phase at mount treated that view as "already
 * entered" and skipped it.
 *
 * A root that the server rendered carries `data-work-pending` (work-list.css
 * holds its content at 0 until then). The server HTML would otherwise show
 * for the whole hydration, vanish when the entrance arms, and fade in: a
 * double fade. The mount takes the attribute off in the same task that arms
 * the entrance, so there is no frame between the two.
 *
 * `data-hold` (set by the shell on a view that follows a study's exit) is
 * carried to the root as `data-work-hold`, which delays the entrance by the
 * exit's duration (work-list.css). A layout effect, so the first painted frame
 * already holds the entrance's 0 state.
 *
 * A close never drops the entrance and a reopen never restarts it, on any page:
 * it plays on under the exit, and is undone once the drawer is closed.
 */
export function useDrawerEntrance(
  rootRef: RefObject<HTMLElement | null>,
  {
    play,
    onOpen,
    reset,
    onClosing,
    playOnRest,
    playLate = false,
  }: DrawerEntrance,
) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    const layer = root?.closest<HTMLElement>(".wd-expand-layer");

    if (!root || !layer) return;

    const reduce = prefersReducedMotion();
    const swapped = root.closest("[data-enter]") !== null;
    const resting = layer.dataset.phase === "open" && !swapped;
    // The bundle came so late that data-js-late had already let the server's
    // markup show: it is on screen, so it does not enter over itself.
    const shown = "jsLate" in document.documentElement.dataset;
    let entered = resting && (!playOnRest || (shown && !playLate));

    if (swapped && root.closest("[data-hold]")) {
      root.dataset.workHold = "";
    }

    const apply = () => {
      const phase = layer.dataset.phase;

      if (phase === "opening" || phase === "open") {
        delete root.dataset.workPending;
      }

      // A close that turned round on this very page (use-morph.ts): its content
      // comes back from where it was, and nothing enters a second time.
      if (layer.dataset.reveal === "settled") {
        if (phase === "opening" || phase === "open") entered = true;
      }

      if (phase === "opening") {
        if (entered) return;
        entered = true;
        if (!reduce) play(root, true);
        return;
      }

      if (phase === "open") {
        onOpen?.(root);
        if (entered) return;
        entered = true;
        if (!reduce) play(root, false);
        return;
      }

      // The entrance may still be running: undoing it here would show every
      // block at full for the exit. It stays entered too, so a reopen finds it
      // where it is: arming it again would restart a scrolled list.
      if (phase === "closing") {
        onClosing?.();
        return;
      }

      if (phase === "closed") {
        entered = false;
        delete root.dataset.workHold;
        reset(root);
      }
    };

    apply();

    const observer = new MutationObserver(apply);
    observer.observe(layer, {
      attributes: true,
      attributeFilter: ["data-phase"],
    });

    return () => {
      observer.disconnect();
      delete root.dataset.workHold;
      reset(root);
    };
  }, [rootRef, play, onOpen, reset, onClosing, playOnRest, playLate]);
}
