import { ENTER_WITH_PANEL } from "@/components/work/enter-with-panel";

/**
 * Throwaway compare of the entrance for the /work and /play index pages
 * (pf-3x9.161). Development only: the root layout emits the script and the CSS,
 * and use-drawer-entrance.ts calls `applyIndexEntrance`, only when NODE_ENV is
 * development. Remove this file and those three uses once Dat has chosen.
 *
 *   /?index-entrance=a1        A, slightly slower
 *   /?index-entrance=a2        A, slower still
 *   /?index-entrance=a         the A Dat picked over "with the panel"
 *   /?index-entrance=current   as shipped
 *
 * The choice lives in `window.name`: it belongs to one tab or one iframe, and
 * outlives client navigation and refresh. sessionStorage would be shared by the
 * compare page's frames, which would overwrite each other. A frame gets its
 * name from the compare page; there `:frame` follows the variant, which
 * also gives it the time warp (time-warp.ts) without its panel.
 */
export type IndexEntrance = "a1" | "a2" | "a" | "current";

export const INDEX_ENTRANCE_SCRIPT = `(function(){var q=new URLSearchParams(location.search).get("index-entrance");var m=/^index-entrance=(?:a1|a2|a|current)(.*)$/.exec(window.name);if(/^(a1|a2|a|current)$/.test(q||""))window.name="index-entrance="+q+(m?m[1]:"");else if(!m)return;document.documentElement.setAttribute("data-index-entrance-tab","");})();`;

/** [step, duration] in ms; all share a 100ms lead and a cap of 6. */
const TIMINGS = { a1: [50, 700], a2: [60, 800], a: [40, 600] };

/**
 * The variants' tokens, on the index scroll column only. The with-panel class
 * they wear zeroes the lead and the cap; `inherit` takes the panel's own back,
 * so a phone keeps today's timing. A tab with a choice also hides the dev
 * horizon tuner, which covers the rows.
 */
export const INDEX_ENTRANCE_CSS = `
html[data-index-entrance-tab] [aria-label="Horizon tuning"] {
  display: none;
}
.wd-index-scroll[data-index-entrance] {
  --wd-enter-lead: inherit;
  --wd-enter-cap: inherit;
  --wd-enter-list-cap: inherit;
}
@media (min-width: 768px) {
  @media not ((orientation: landscape) and (max-height: 500px) and (pointer: coarse)) {
${Object.entries(TIMINGS)
  .map(
    ([variant, [step, duration]]) => `
    .wd-index-scroll[data-index-entrance="${variant}"] {
      --wd-enter-lead: 100ms;
      --wd-enter-step: ${step}ms;
      --wd-enter-list-cap: 6;
      --wd-enter-duration: ${duration}ms;
    }`,
  )
  .join("")}
  }
}`;

/**
 * Puts the tab's variant on the scroll column `root` sits in, if `root` is one
 * of the two index pages. The with-panel class is what lets a running entrance
 * play on through a close, a reopen and a copy (enter-with-panel.ts); the
 * tokens above keep the cascade. Called before the entrance arms and before the
 * shell looks for the class.
 */
export function applyIndexEntrance(root: HTMLElement): void {
  const variant = /^index-entrance=(a1|a2|a)\b/.exec(window.name)?.[1];
  const scroll = root.closest<HTMLElement>(".wd-index-scroll");
  if (!variant || !scroll || !root.querySelector(".wd-work-list")) return;

  scroll.dataset.indexEntrance = variant;
  scroll.classList.add(ENTER_WITH_PANEL);
}
