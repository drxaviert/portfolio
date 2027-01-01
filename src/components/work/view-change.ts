import {
  getIndexLayout,
  getIndexView,
  gridFits,
  setIndexLayout,
} from "@/lib/index-view";
import { readMs, readToken } from "@/lib/motion-tokens";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { enterView } from "./entrance-stagger";
import { releaseTiles } from "./focus-wall";
import { ROW_GLIDE_ID } from "./row-glide";
import { blurOf } from "./work-filter";
import {
  ENTER_FROM,
  readVis,
  remaining,
  REST,
  scaledMs,
  type Vis,
} from "./work-filter-motion";

/** entrance.css `--wd-view-*`, for a list no stylesheet reaches (tests). */
const FALLBACK = { outMs: 120, inMs: 400, reducedMs: 120 };

/**
 * The change between list and grid: the whole view fades out, the layout is
 * swapped while nothing shows, and the new one enters row by row, as the page
 * itself does (entrance-stagger.ts), out of the same blur. The view goes into
 * `--wd-defocus-out`, as a study that leaves does. No tile travels to its row.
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
    /** The new layout is there, its items tagged to enter, and not painted. */
    private afterSwap: () => void = () => {},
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
    if (getIndexLayout() === getIndexView()) return;
    this.swap();
    this.afterSwap();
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
    this.play(from, { opacity: 0, y: from.y, blur: this.blur() });
    if (!this.anim) return;
    (this.anim as Animation).onfinish = () => {
      this.beforeSwap();
      this.swap();
      if (prefersReducedMotion()) {
        this.afterSwap();
        this.enter({ ...ENTER_FROM, blur: 0 });
        return;
      }
      enterView(this.view, this.scroller());
      this.afterSwap();
      this.stop();
    };
  }

  /** What leaves blurs by this much; 0 on a touch screen. */
  private blur() {
    return blurOf(readToken("--wd-defocus-out", this.view) || "") ?? 0;
  }

  private enter(from: Vis) {
    this.stop();
    this.play(from, REST);
    if (!this.anim) return;
    (this.anim as Animation).onfinish = () => this.stop();
  }

  private play(from: Vis, to: Vis) {
    const reduce = prefersReducedMotion();
    const out = to.opacity === 0;
    const full = reduce
      ? (readMs("--duration-short-2", this.view) ?? FALLBACK.reducedMs)
      : out
        ? (readMs("--wd-view-out", this.view) ?? FALLBACK.outMs)
        : (readMs("--wd-view-in", this.view) ?? FALLBACK.inMs);
    // The full fade, the short rise and the full blur.
    const range = { opacity: 1, y: ENTER_FROM.y, blur: this.blur() };
    const left = remaining(from, to, range, reduce);
    const pose = ({ opacity, y, blur }: Vis) =>
      reduce
        ? { opacity }
        : {
            opacity,
            transform: `translateY(${y}px)`,
            filter: blur > 0.01 ? `blur(${blur}px)` : "none",
          };

    this.anim = this.view.animate([pose(from), pose(to)], {
      duration: scaledMs(full, left),
      easing:
        (!out && !reduce && readToken("--wd-view-ease", this.view)) ||
        "ease-out",
      fill: "both",
    });
  }

  private swap() {
    // An open row's transforms and clips belong to the tiles, not to the rows.
    releaseTiles(this.view);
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
