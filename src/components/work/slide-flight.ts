/**
 * The slide variant's one flight (pf-3x9.106): open, close, a close during the
 * open, a reopen during the close and the Browser Back ghost all call
 * `slideDrawer` with a direction. Geometry and timing are in slide-model.ts.
 *
 * Plain WAAPI on `transform`, panel and nav on identical keyframe offsets, so
 * the compositor keeps their gap exact. The easing is baked into the keyframes:
 * the nav's path has a corner (the catch) that no single curve can describe.
 */
import { rideNav } from "@/components/nav/nav-flight";
import type { NavRide } from "@/components/nav/nav-flight";
import {
  closeRun,
  drawerTop,
  navBox,
  openRun,
  sampleRun,
  slideGeometry,
} from "./slide-model";
import type { SlideGeometry } from "./slide-model";

export type SlideFlight = {
  /** Freeze where it is; the next flight starts from here. */
  stop: () => void;
  /** Jump to this flight's end. */
  complete: () => void;
  /** Resolves when the flight reaches its end; never after `stop`. */
  finished: Promise<void>;
};

type Active = { panel: HTMLElement; now: () => number; stop: () => void };

/** Only one flight at a time: there is one nav. */
let active: Active | null = null;
/** Where a frozen panel stopped. */
const frozen = new WeakMap<HTMLElement, number>();

/** Where `panel` is right now, 0 (below) to 1. A panel at rest is at 1. */
export function slidePosition(panel: HTMLElement): number {
  if (active?.panel === panel) return active.now();

  return frozen.get(panel) ?? 1;
}

function panelTransform(g: SlideGeometry, p: number, zoom: number): string {
  return `translate3d(0px, ${(drawerTop(g, p) - g.restTop) / zoom}px, 0px)`;
}

function navTransform(g: SlideGeometry, ride: NavRide, p: number): string {
  const box = navBox(g, p);

  return box ? ride.transformFor(box) : "none";
}

export function slideDrawer(
  panel: HTMLElement,
  to: "open" | "closed",
  from: number,
): SlideFlight {
  active?.stop();

  const motion = to === "open" ? openRun(from) : closeRun(from);
  const end = to === "open" ? 1 : 0;

  // Measure the panel's resting box: no transform, no leftover animation.
  panel.style.removeProperty("transform");
  const layer = panel.closest<HTMLElement>(".wd-expand-layer");
  const zoom =
    layer && layer.offsetWidth
      ? layer.getBoundingClientRect().width / layer.offsetWidth
      : 1;
  const ride = rideNav(to === "open" ? "reader" : "home");
  const geometry = slideGeometry({
    restTop: panel.getBoundingClientRect().top,
    viewportHeight: window.innerHeight,
    // A hidden dock (the under-768 gate) has no box to carry.
    nav:
      ride && ride.reader.width > 0
        ? { home: ride.home, reader: ride.reader }
        : null,
  });

  const pose = (p: number) => {
    panel.style.transform = panelTransform(geometry, p, zoom);
    if (ride) ride.element.style.transform = navTransform(geometry, ride, p);
  };

  // The first frame is written inline, so nothing paints at rest before the
  // animations take over.
  pose(from);

  const animations: Animation[] = [];
  let done = false;
  let fallback = 0;
  let resolve: () => void = () => undefined;
  const finished = new Promise<void>((r) => {
    resolve = r;
  });

  const now = () => {
    const elapsed = Number(animations[0]?.currentTime ?? 0);

    return motion.at(Math.min(motion.durationMs, Math.max(0, elapsed)));
  };

  const release = () => {
    done = true;
    window.clearTimeout(fallback);
    window.removeEventListener("resize", complete);
    for (const animation of animations) animation.cancel();
    if (active === self) active = null;
  };

  function complete() {
    if (done) return;

    frozen.set(panel, end);
    pose(end);
    release();
    // At rest the CSS owns both boxes again. A closed panel keeps its
    // off-screen transform until the shell hides it.
    if (to === "open") panel.style.removeProperty("transform");
    ride?.finish();
    resolve();
  }

  function stop() {
    if (done) return;

    const p = now();
    frozen.set(panel, p);
    pose(p);
    release();
  }

  const self: Active = { panel, now, stop };
  active = self;
  ride?.hold(stop);

  if (motion.durationMs <= 0 || typeof panel.animate !== "function") {
    queueMicrotask(complete);
  } else {
    const samples = sampleRun(geometry, motion);
    const options: KeyframeAnimationOptions = {
      duration: motion.durationMs,
      easing: "linear",
      fill: "both",
    };

    animations.push(
      panel.animate(
        samples.map(({ p, offset }) => ({
          offset,
          transform: panelTransform(geometry, p, zoom),
        })),
        options,
      ),
    );
    if (ride) {
      animations.push(
        ride.element.animate(
          samples.map(({ p, offset }) => ({
            offset,
            transform: navTransform(geometry, ride, p),
          })),
          options,
        ),
      );
    }

    animations[0].onfinish = complete;
    // A stopped frame loop (a background tab) must not strand the nav mid-way.
    fallback = window.setTimeout(complete, motion.durationMs + 1000);
    // A resize moves every measured box: land, and let CSS reflow it.
    window.addEventListener("resize", complete);
  }

  return { stop, complete, finished };
}
