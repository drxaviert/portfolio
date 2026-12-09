/**
 * The slide variant's one flight (pf-3x9.106): open, close, a close during the
 * open, a reopen during the close and the Browser Back ghost all call
 * `slideDrawer` with a direction. Geometry and timing are in slide-model.ts.
 *
 * Plain WAAPI on `transform`, panel and nav on identical keyframe offsets, so
 * the compositor keeps their gap exact. A backward run is built as its own
 * forward-playing animation with the keyframes reversed rather than with a
 * negative `playbackRate`, which the motion-debug time warp overwrites.
 */
import { rideNav } from "@/components/nav/nav-flight";
import type { NavRide } from "@/components/nav/nav-flight";
import {
  SLIDE_MS,
  drawerTop,
  navBox,
  sampleTimes,
  slideGeometry,
} from "./slide-model";
import type { SlideGeometry } from "./slide-model";

export type SlideFlight = {
  /** Freeze where it is; the next flight turns round from here. */
  stop: () => void;
  /** Jump to this flight's end. */
  complete: () => void;
  /** Resolves when the flight reaches its end; never after `stop`. */
  finished: Promise<void>;
  /** How long this flight takes from where it started. */
  seconds: number;
};

type Run = { panel: HTMLElement; now: () => number; stop: () => void };

/** Only one flight at a time: there is one nav. */
let active: Run | null = null;
/** Where a frozen panel stopped on the timeline. */
const frozen = new WeakMap<HTMLElement, number>();

/** Where `panel` is on the timeline right now. A panel at rest is at the end. */
export function slideTime(panel: HTMLElement): number {
  if (active?.panel === panel) return active.now();

  return frozen.get(panel) ?? SLIDE_MS;
}

function panelTransform(g: SlideGeometry, t: number, zoom: number): string {
  return `translate3d(0px, ${(drawerTop(g, t) - g.restTop) / zoom}px, 0px)`;
}

function navTransform(g: SlideGeometry, ride: NavRide, t: number): string {
  const box = navBox(g, t);

  return box ? ride.transformFor(box) : "none";
}

export function slideDrawer(
  panel: HTMLElement,
  to: "open" | "closed",
  from: number,
): SlideFlight {
  active?.stop();

  const end = to === "open" ? SLIDE_MS : 0;
  const span = Math.abs(end - from);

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

  const pose = (t: number) => {
    panel.style.transform = panelTransform(geometry, t, zoom);
    if (ride) ride.element.style.transform = navTransform(geometry, ride, t);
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
    const travelled = Math.min(span, Math.max(0, elapsed));

    return to === "open" ? from + travelled : from - travelled;
  };

  const release = () => {
    done = true;
    window.clearTimeout(fallback);
    window.removeEventListener("resize", complete);
    for (const animation of animations) animation.cancel();
    if (active === run) active = null;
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

    const t = now();
    frozen.set(panel, t);
    pose(t);
    release();
  }

  const run: Run = { panel, now, stop };
  active = run;
  ride?.hold(stop);

  if (span === 0 || typeof panel.animate !== "function") {
    queueMicrotask(complete);
  } else {
    const samples = sampleTimes(geometry, from, end);
    const options: KeyframeAnimationOptions = {
      duration: span,
      easing: "linear",
      fill: "both",
    };

    animations.push(
      panel.animate(
        samples.map(({ t, offset }) => ({
          offset,
          transform: panelTransform(geometry, t, zoom),
        })),
        options,
      ),
    );
    if (ride) {
      animations.push(
        ride.element.animate(
          samples.map(({ t, offset }) => ({
            offset,
            transform: navTransform(geometry, ride, t),
          })),
          options,
        ),
      );
    }

    animations[0].onfinish = complete;
    // A stopped frame loop (a background tab) must not strand the nav mid-way.
    fallback = window.setTimeout(complete, span + 1000);
    // A resize moves every measured box: land, and let CSS reflow it.
    window.addEventListener("resize", complete);
  }

  return { stop, complete, finished, seconds: span / 1000 };
}
