import { ENTER_WITH_PANEL } from "@/components/work/enter-with-panel";

/**
 * Throwaway compare of two entrances for the /work and /play index pages
 * (pf-3x9.161). Development only: the root layout emits the script and the CSS,
 * and use-drawer-entrance.ts calls `applyIndexEntrance`, only when NODE_ENV is
 * development. Remove this file and those three uses once Dat has chosen.
 *
 *   /?index-entrance=a         tighter cascade
 *   /?index-entrance=b         everything with the panel (enter-with-panel.ts)
 *   /?index-entrance=current   as shipped
 *
 * The choice lives in `window.name`: it belongs to one tab or one iframe, and
 * outlives client navigation and refresh. sessionStorage would be shared by the
 * compare page's frames, which would overwrite each other. A frame gets its
 * name from the compare page; there `:frame` follows the variant, which
 * also gives it the time warp (time-warp.ts) without its panel.
 */
export type IndexEntrance = "a" | "b" | "current";

export const INDEX_ENTRANCE_SCRIPT = `(function(){var q=new URLSearchParams(location.search).get("index-entrance");var m=/^index-entrance=(?:a|b|current)(.*)$/.exec(window.name);if(/^(a|b|current)$/.test(q||""))window.name="index-entrance="+q+(m?m[1]:"");else if(!m)return;document.documentElement.setAttribute("data-index-entrance-tab","");})();`;

/**
 * Variant A's tokens, on the index scroll column only; a phone keeps today's.
 * A tab with a choice also hides the dev horizon tuner, which covers the rows.
 */
export const INDEX_ENTRANCE_CSS = `
html[data-index-entrance-tab] [aria-label="Horizon tuning"] {
  display: none;
}
@media (min-width: 768px) {
  @media not ((orientation: landscape) and (max-height: 500px) and (pointer: coarse)) {
    .wd-index-scroll[data-index-entrance="a"] {
      --wd-enter-lead: 100ms;
      --wd-enter-step: 40ms;
      --wd-enter-list-cap: 6;
      --wd-enter-duration: 600ms;
    }
  }
}`;

/**
 * Puts the tab's variant on the scroll column `root` sits in, if `root` is one
 * of the two index pages. Called before the entrance arms and before the shell
 * asks whether the page enters with the panel.
 */
export function applyIndexEntrance(root: HTMLElement): void {
  const variant = /^index-entrance=(a|b)\b/.exec(window.name)?.[1];
  const scroll = root.closest<HTMLElement>(".wd-index-scroll");
  if (!variant || !scroll || !root.querySelector(".wd-work-list")) return;

  scroll.dataset.indexEntrance = variant;
  scroll.classList.toggle(ENTER_WITH_PANEL, variant === "b");
}
