/**
 * The one stagger counter behind every staggered content entrance (docs/design-system/
 * motion-tokens.md, "Entrance stagger"). A *beat* is a group of elements that
 * land together (a row, a study's block, the three kickers of a header band).
 * Beats are numbered 0, 1, 2... in reading order and each gets its number in a
 * custom property; CSS turns it into a delay with the shared step token:
 *
 *   delay = base + min(i, cap) * var(--duration-stagger-2)
 *
 * Work index rows tag `--work-enter-i` (work-list.css, no cap: the list is the
 * beat). The Play reader tags `--wd-enter-i` (entrance.css, capped). Same counter,
 * two property names. A case study and About have no beats: they enter all at
 * once, with the panel (enter-with-panel.ts).
 */

export type StaggerOptions = {
  /** Custom property that receives the beat number. */
  prop: string;
  /** Data attribute set (empty) on each tagged element, when the CSS wants one. */
  attr?: string;
  /** Beats before this number are left untagged; counting starts here. */
  from?: number;
  /**
   * A beat with no rendered element (display: none) does not take a number, so
   * a hidden block leaves no gap in the rhythm. Reads computed style, so it is
   * opt-in.
   */
  skipHidden?: boolean;
};

function rendered(el: HTMLElement): boolean {
  return getComputedStyle(el).display !== "none";
}

/**
 * Tags `beats` in order and returns how many beats got a number.
 * Idempotent: a re-run overwrites the earlier numbers.
 */
export function tagStagger(
  beats: readonly (readonly (HTMLElement | null)[])[],
  { prop, attr, from = 0, skipHidden = false }: StaggerOptions,
): number {
  let n = 0;

  beats.forEach((beat, b) => {
    const els = beat.filter((el): el is HTMLElement => el !== null);
    const live = skipHidden ? els.filter(rendered) : els;

    if (b < from || live.length === 0) return;

    for (const el of live) {
      if (attr !== undefined) el.setAttribute(`data-${attr}`, "");
      el.style.setProperty(prop, String(n));
    }

    n += 1;
  });

  return n;
}
