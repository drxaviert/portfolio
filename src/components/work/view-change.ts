import {
  getIndexLayout,
  getIndexView,
  gridFits,
  setIndexLayout,
} from "@/lib/index-view";
import { readMs, readToken } from "@/lib/motion-tokens";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { enterView } from "./entrance-stagger";
import { ROW_GLIDE_ID } from "./row-glide";
import { ENTER_FROM, readVis, remaining, scaledMs } from "./work-filter-motion";

/** How far apart the two poses are: the full fade and the short rise. */
const RANGE = { opacity: 1, y: ENTER_FROM.y, blur: 0 };

/** entrance.css `--wd-view-*`, for a list no stylesheet reaches (tests). */
const FALLBACK = { outMs: 120, inMs: 400, reducedMs: 120 };

/**
 * The change between list and grid: the whole view fades out, the layout is
 * swapped while nothing shows, and the new one enters row by row, as the page
 * itself does (entrance-stagger.ts). No tile travels to its row.
 *
 * It can be turned at any moment, on the filter's own handoff rule
 * (work-filter-motion.ts): each leg starts from what is painted and takes the
 * share of its length still to cover. Turned back before the swap, the view
 * that was leaving simply comes back, its rows still wherever their entrance has
 * got to: the fade out and back is on the view, the entrance on the rows.
 */
export class ViewChange {
  private anim: Animation | null = null;
  private leaving = false;

  constructor(
    private view: HTMLElement,
    private scroller: () => HTMLElement | null,
    /** Nothing shows and the layout is next: settle which items there are. */
    private beforeSwap: () => void = () => {},
  ) {}

  /** Bring the page to the visitor's choice. */
  sync() {
    const settled = getIndexLayout() === getIndexView();
    if (settled && !this.leaving) return;

    // Too narrow for a grid, or nothing to play it with: nothing to see.
    if (!gridFits() || typeof this.view.animate !== "function") {
      this.finish();
      return;
    }

    if (settled) this.enter(readVis(this.view));
    else if (!this.leaving) this.leave();
  }

  /** The list is going: leave the page as the visitor chose it. */
  finish() {
    this.stop();
    if (getIndexLayout() !== getIndexView()) this.swap();
  }

  private stop() {
    if (this.anim) this.anim.onfinish = null;
    this.anim?.cancel();
    this.anim = null;
    this.leaving = false;
  }

  private leave() {
    const from = readVis(this.view);
    this.stop();
    this.leaving = true;
    this.play({ opacity: from.opacity, y: from.y }, { opacity: 0, y: from.y });
    if (!this.anim) return;
    (this.anim as Animation).onfinish = () => {
      this.beforeSwap();
      this.swap();
      if (prefersReducedMotion()) {
        this.enter(ENTER_FROM);
        return;
      }
      enterView(this.view, this.scroller());
      this.stop();
    };
  }

  private enter(from: { opacity: number; y: number }) {
    this.stop();
    this.play(from, { opacity: 1, y: 0 });
    if (!this.anim) return;
    (this.anim as Animation).onfinish = () => this.stop();
  }

  private play(
    from: { opacity: number; y: number },
    to: { opacity: number; y: number },
  ) {
    const reduce = prefersReducedMotion();
    const out = to.opacity === 0;
    const full = reduce
      ? (readMs("--duration-short-2", this.view) ?? FALLBACK.reducedMs)
      : out
        ? (readMs("--wd-view-out", this.view) ?? FALLBACK.outMs)
        : (readMs("--wd-view-in", this.view) ?? FALLBACK.inMs);
    const left = remaining(
      { ...from, blur: 0 },
      { ...to, blur: 0 },
      RANGE,
      reduce,
    );
    const pose = ({ opacity, y }: { opacity: number; y: number }) =>
      reduce ? { opacity } : { opacity, transform: `translateY(${y}px)` };

    this.anim = this.view.animate([pose(from), pose(to)], {
      duration: scaledMs(full, left),
      easing:
        (!out && !reduce && readToken("--wd-view-ease", this.view)) ||
        "ease-out",
      fill: "both",
    });
  }

  private swap() {
    // A filter's glide was measured in the layout that is going.
    this.view.getAnimations?.({ subtree: true }).forEach((animation) => {
      if (animation.id === ROW_GLIDE_ID) animation.cancel();
    });

    // The switch scrolls with the page and was just pressed: nothing above the
    // list may move, whatever the browser would anchor to.
    const scroller = this.scroller();
    const top = scroller?.scrollTop ?? 0;
    setIndexLayout(getIndexView());
    if (scroller && top > 0) scroller.scrollTop = top;
  }
}
