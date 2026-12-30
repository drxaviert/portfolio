/**
 * The with-panel entrance (pf-3x9.150, .160): on every text study, under /work or
 * /play, and on About, everything enters at once, on the frame the panel starts to
 * rise.
 *
 * What is below the fold at the open waits and reveals on scroll instead
 * (motion/scroll-reveal.ts).
 *
 * One class on the page's scroll column says so, and both halves of the
 * entrance read it: entrance.css sets the beat cap to 0 under it, and
 * use-morph.ts releases the content with the flight. A page takes the entrance
 * by wearing the class; it carries no timing of its own.
 *
 * With no beats there is nothing for a script to number, so a study's server
 * markup enters from first paint and hydration adds nothing. About is still held
 * until hydration (use-drawer-entrance.ts): its paragraphs are re-broken there
 * (even-rag.tsx), which must not happen to text that is already showing.
 *
 * It starts with the open, so most interruptions land in the middle of it. As on
 * every drawer page, the index pages included, the running entrance is never
 * dropped or restarted by a close: it plays on under the exit and through a
 * turn-round (use-drawer-entrance.ts, use-morph.ts), and a leaving copy, Back's
 * or a swap's, keeps the state it had reached (view-snapshot.ts).
 */
export const ENTER_WITH_PANEL = "wd-enter-with-panel";

/** Whether the page in `panel` enters with it (a leaving copy does not count). */
export function entersWithPanel(panel: HTMLElement): boolean {
  return (
    panel.querySelector(
      `.wd-drawer-view:not([data-leave]) .${ENTER_WITH_PANEL}`,
    ) !== null
  );
}
