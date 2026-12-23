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
  /** The drawer is closing or the view is going: undo what `play` set. */
  reset: (root: HTMLElement) => void;
  /**
   * Whether a view that mounts while the drawer is already open and was not
   * brought in by a swap (a direct load, a soft open) plays. A view that a
   * swap mounted always plays.
   */
  playOnRest: boolean;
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
 * `data-return` (a study handing back to an index already seen) plays too, as
 * the softer return: the root is marked `data-work-return` (work-list.css times
 * it from --wd-return-duration), with no lead for the panel, and the row the
 * study was opened from is marked `data-work-stay`, so it does not move.
 */
export function useDrawerEntrance(
  rootRef: RefObject<HTMLElement | null>,
  { play, onOpen, reset, playOnRest }: DrawerEntrance,
) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    const layer = root?.closest<HTMLElement>(".wd-expand-layer");

    if (!root || !layer) return;

    const reduce = prefersReducedMotion();
    const swapped = root.closest("[data-enter]") !== null;
    // A return to this page (the shell's mark). A close ends it: the next
    // open is an ordinary entrance.
    const back = root.closest("[data-return]");
    let returning = back !== null;
    let arriving = returning;
    let entered = layer.dataset.phase === "open" && !swapped && !playOnRest;
    const stayHref = back?.getAttribute("data-return");
    const stay = stayHref
      ? root.querySelector(`li a[href="${stayHref}"]`)?.closest("li")
      : null;

    if (returning) {
      root.dataset.workReturn = "";
      stay?.setAttribute("data-work-stay", "");
    }

    const endReturn = () => {
      returning = false;
      delete root.dataset.workReturn;
      stay?.removeAttribute("data-work-stay");
    };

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
      if (layer.dataset.reveal === "settled" && !arriving) {
        if (phase === "opening" || phase === "open") entered = true;
      }

      if (phase === "opening") {
        if (entered) return;
        entered = true;
        if (!reduce) play(root, !returning);
        return;
      }

      if (phase === "open") {
        onOpen?.(root);
        if (entered) return;
        entered = true;
        if (!reduce) play(root, false);
        return;
      }

      if (phase === "closing" || phase === "closed") {
        entered = false;
        delete root.dataset.workHold;
        endReturn();
        reset(root);
      }
    };

    apply();
    arriving = false;

    const observer = new MutationObserver(apply);
    observer.observe(layer, {
      attributes: true,
      attributeFilter: ["data-phase"],
    });

    return () => {
      observer.disconnect();
      delete root.dataset.workHold;
      endReturn();
      reset(root);
    };
  }, [rootRef, play, onOpen, reset, playOnRest]);
}
