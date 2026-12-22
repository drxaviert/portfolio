import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mq } from "@/lib/breakpoints";
import { describe, expect, it } from "vitest";
import {
  TRANSITION,
  boxInsideViewport,
  canClose,
  canOpen,
  closeComplete,
  closeFadeProgress,
  closeScrollOffset,
  closeShrinkProgress,
  closeSiblingFadeProgress,
  fadeOutProgress,
  FIT,
  fitBox,
  glideProgress,
  growProgress,
  nextPhase,
  openComplete,
  pickCloseTarget,
  resizeOpenScroll,
  resolveRebindIndices,
  shortestWrappedDelta,
  viewerOpenNeedsFrames,
} from "./transition";
import type { TransitionPhase } from "./transition";
import { planePosition } from "./wrap";

describe("shortestWrappedDelta", () => {
  it("takes the direct route inside a period", () => {
    expect(shortestWrappedDelta(0, 90, 100)).toBe(90);
    expect(shortestWrappedDelta(0, -90, 100)).toBe(-90);
    expect(shortestWrappedDelta(-40, 40, 100)).toBe(80);
  });

  it("crosses the seam the short way", () => {
    expect(shortestWrappedDelta(90, -90, 100)).toBe(20);
    expect(shortestWrappedDelta(-90, 90, 100)).toBe(-20);
  });

  it("keeps the exact half-period and handles zero", () => {
    expect(shortestWrappedDelta(0, 100, 100)).toBe(100);
    expect(shortestWrappedDelta(0, 0, 100)).toBe(0);
    expect(shortestWrappedDelta(5, -5, 0)).toBe(-10);
  });
});

describe("transition state machine", () => {
  it("walks idle -> opening -> open -> closing -> idle", () => {
    let phase: TransitionPhase = "idle";

    phase = nextPhase(phase, "open");
    expect(phase).toBe("opening");
    phase = nextPhase(phase, "opened");
    expect(phase).toBe("open");
    phase = nextPhase(phase, "close");
    expect(phase).toBe("closing");
    phase = nextPhase(phase, "closed");
    expect(phase).toBe("idle");
  });

  it("ignores clicks and stale events mid-transition", () => {
    expect(nextPhase("opening", "open")).toBe("opening");
    expect(nextPhase("closing", "open")).toBe("closing");
    expect(nextPhase("open", "open")).toBe("open");
    expect(nextPhase("idle", "close")).toBe("idle");
    expect(nextPhase("opening", "closed")).toBe("opening");
    expect(nextPhase("closing", "opened")).toBe("closing");
  });

  it("only opens from idle and closes from open", () => {
    expect(canOpen("idle")).toBe(true);
    expect(canOpen("opening")).toBe(false);
    expect(canOpen("open")).toBe(false);
    expect(canClose("open")).toBe(true);
    expect(canClose("opening")).toBe(false);
    expect(canClose("closing")).toBe(false);
  });
});

describe("transition timeline", () => {
  it("glides for 1s with power3.inOut", () => {
    expect(glideProgress(0)).toBe(0);
    expect(glideProgress(500)).toBeCloseTo(0.5, 6);
    expect(glideProgress(TRANSITION.glideMs)).toBe(1);
  });

  it("fades the other planes over 0.9s", () => {
    expect(fadeOutProgress(0)).toBe(0);
    expect(fadeOutProgress(450)).toBeCloseTo(0.5, 6);
    expect(fadeOutProgress(TRANSITION.fadeOutMs)).toBe(1);
  });

  it("grows after 850ms and finishes at 1450ms", () => {
    expect(growProgress(0)).toBe(0);
    expect(growProgress(TRANSITION.growDelayMs)).toBe(0);
    expect(growProgress(TRANSITION.growDelayMs + 300)).toBeCloseTo(0.875, 6);
    expect(growProgress(TRANSITION.growDelayMs + TRANSITION.growMs)).toBe(1);
    expect(openComplete(TRANSITION.growDelayMs + TRANSITION.growMs - 1)).toBe(
      false,
    );
    expect(openComplete(TRANSITION.growDelayMs + TRANSITION.growMs)).toBe(true);
  });

  it("lands the 600ms shrink at 800ms and closes after the sibling tail", () => {
    expect(closeShrinkProgress(TRANSITION.closeCrossFadeMs)).toBe(0);
    expect(closeShrinkProgress(500)).toBeCloseTo(0.5, 6);
    expect(
      closeShrinkProgress(TRANSITION.closeCrossFadeMs + TRANSITION.closeShrinkMs),
    ).toBe(1);
    expect(
      closeFadeProgress(
        TRANSITION.closeCrossFadeMs + TRANSITION.closeFadeDelayMs,
      ),
    ).toBe(0);
    expect(closeFadeProgress(500)).toBeCloseTo(0.5, 6);
    expect(closeFadeProgress(TRANSITION.closeTotalMs)).toBe(1);
    expect(closeComplete(TRANSITION.closeTotalMs - 1)).toBe(false);
    expect(closeComplete(TRANSITION.closeTotalMs)).toBe(true);
  });

  it("lands the shrink, lens and scroll at 800ms, then finishes the grid tail before close", () => {
    const landing =
      TRANSITION.closeCrossFadeMs + TRANSITION.closeShrinkMs;

    expect(closeShrinkProgress(landing)).toBe(1);
    expect(closeFadeProgress(landing)).toBe(1);
    expect(closeScrollOffset(120, 940, landing)).toBe(120);
    // The close is deliberately not complete when the tile lands any more:
    // the sibling fade tail is still running behind it.
    expect(TRANSITION.closeTotalMs).toBeGreaterThan(landing);
    expect(TRANSITION.closeTotalMs).toBe(
      TRANSITION.closeSiblingFadeDelayMs +
        TRANSITION.closeSiblingFadeMs,
    );
    expect(closeComplete(landing)).toBe(false);
    expect(closeComplete(TRANSITION.closeTotalMs)).toBe(true);
  });
});

describe("close sibling fade", () => {
  it("holds the siblings until the tile is nearly home, then fades the grid in behind it", () => {
    const shrinkStart = TRANSITION.closeCrossFadeMs;
    const shrinkEnd = shrinkStart + TRANSITION.closeShrinkMs;
    const fadeStart = TRANSITION.closeSiblingFadeDelayMs;
    const fadeEnd = fadeStart + TRANSITION.closeSiblingFadeMs;

    expect(closeSiblingFadeProgress(0)).toBe(0);
    expect(closeSiblingFadeProgress(fadeStart - 1)).toBe(0);
    expect(closeSiblingFadeProgress(fadeStart)).toBe(0);
    expect(closeSiblingFadeProgress(fadeStart + 150)).toBeCloseTo(0.5, 6);
    expect(closeSiblingFadeProgress(fadeEnd)).toBe(1);

    // The fade starts at 80-90% of the shrink, while the featured tile is
    // still shrinking but within a few percent of its slot.
    const startRatio = (fadeStart - shrinkStart) / TRANSITION.closeShrinkMs;
    expect(startRatio).toBeGreaterThanOrEqual(0.8);
    expect(startRatio).toBeLessThanOrEqual(0.9);

    // The tile lands before the grid is done; only a sliver of the fade has
    // played at the landing frame, so the grid fills in behind it.
    expect(shrinkEnd).toBeLessThan(fadeEnd);
    expect(closeSiblingFadeProgress(shrinkEnd)).toBeGreaterThan(0);
    expect(closeSiblingFadeProgress(shrinkEnd)).toBeLessThan(0.2);

    // The close total covers the sibling tail; the tile has landed by then.
    expect(TRANSITION.closeTotalMs).toBe(fadeEnd);
    expect(closeSiblingFadeProgress(TRANSITION.closeTotalMs)).toBe(1);
    expect(closeComplete(TRANSITION.closeTotalMs - 1)).toBe(false);
    expect(closeComplete(TRANSITION.closeTotalMs)).toBe(true);
  });
});

describe("close return glide", () => {
  it("starts on the focus slot, waits out the cross-fade, then lands home", () => {
    const home = 120;
    const focus = 940;

    expect(closeScrollOffset(home, focus, 0)).toBe(focus);
    expect(closeScrollOffset(home, focus, TRANSITION.closeCrossFadeMs)).toBe(
      focus,
    );
    expect(
      closeScrollOffset(
        home,
        focus,
        TRANSITION.closeCrossFadeMs + TRANSITION.closeShrinkMs / 2,
      ),
    ).toBeCloseTo((home + focus) / 2, 6);
    expect(
      closeScrollOffset(
        home,
        focus,
        TRANSITION.closeCrossFadeMs + TRANSITION.closeShrinkMs,
      ),
    ).toBe(home);
    expect(closeScrollOffset(home, focus, TRANSITION.closeTotalMs)).toBe(home);
  });

  it("moves monotonically from the focus to the pre-open scroll", () => {
    let previous = 940;

    for (let elapsed = 0; elapsed <= TRANSITION.closeTotalMs; elapsed += 40) {
      const value = closeScrollOffset(120, 940, elapsed);
      expect(value).toBeLessThanOrEqual(previous + 1e-6);
      expect(value).toBeGreaterThanOrEqual(120 - 1e-6);
      previous = value;
    }
  });

  it("keeps the close landing at the pre-open offset through a resize", () => {
    const open = resizeOpenScroll(500, -120, 500, -180, -60, 1);

    // Same focus screen point: base + scroll is unchanged.
    expect(-60 + open.scroll).toBe(-180 + 500);
    // Same home offset from the focus: the close lands on the same slot.
    expect(open.from - open.to).toBe(-120 - 500);
  });

  it("scales the home offset with the viewport like the pre-open view", () => {
    const open = resizeOpenScroll(500, -120, 500, 0, 0, 0.5);

    // The focus stays put; the home offset halves with the viewport.
    expect(open.to).toBe(500);
    expect(open.scroll).toBe(500);
    expect(open.from - open.to).toBe((-120 - 500) * 0.5);
  });

  it("is a no-op when the rebuilt grid keeps the same base", () => {
    expect(resizeOpenScroll(300, 40, 300, 12, 12, 1)).toEqual({
      scroll: 300,
      from: 40,
      to: 300,
    });
  });

  it("re-anchors the open focus when the resize changes the wrap period", () => {
    // A panned open one old 4914px period from the canonical slot, resized
    // from the 1440x900 grid (pitch 238) to 1280x800 (pitch 206).
    const previousBase = 936;
    const nextBase = 824;
    const halfPeriod = 1957;
    const oldTo = 3978;
    const oldFrom = 3999.84;
    const scale = 1248 / 1408;

    const open = resizeOpenScroll(
      oldTo,
      oldFrom,
      oldTo,
      previousBase,
      nextBase,
      scale,
      halfPeriod,
    );

    // The retargeted focus centres the plane under the new period.
    expect(planePosition(nextBase, open.to, halfPeriod)).toBeCloseTo(0, 9);
    // The home offset (the pre-open position relative to the focus) scales.
    expect(open.from - open.to).toBeCloseTo((oldFrom - oldTo) * scale, 9);
    // The plain translation would leave the opened plane 1000px off centre.
    expect(
      planePosition(
        nextBase,
        oldTo + previousBase - nextBase,
        halfPeriod,
      ),
    ).toBeCloseTo(1000, 6);
    // Mid-animation poses keep the plain shift; the caller recentres only the
    // held open.
    expect(open.scroll).toBe(oldTo + previousBase - nextBase);
  });
});

describe("fitBox", () => {
  it("fits the media ratio inside 88vw x 80vh", () => {
    expect(fitBox(1000, 500, 1000, 1000)).toEqual({
      width: 880,
      height: 440,
    });
  });

  it("keeps the 16px page gutter a side on every phone width", () => {
    const globals = readFileSync(
      join(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    expect(globals).toContain(`--page-gutter: max(${FIT.phoneGutter}px,`);

    for (const width of [320, 390, 430, 767]) {
      expect(fitBox(1920, 1080, width, 900).width).toBe(width - 32);
    }
    // From 768 the share of the viewport is back.
    expect(fitBox(1920, 1080, 768, 1024).width).toBe(Math.round(768 * 0.88));
    // Tall media is still bound by the height.
    expect(fitBox(1080, 1920, 390, 700).height).toBe(Math.round(700 * 0.8));
  });

  it("leaves the pill and the caption their room on a phone on its side", () => {
    expect(mq.phoneLandscape).toContain(`${FIT.landscapeMaxHeight}px`);

    for (const [width, height] of [
      [568, 320],
      [667, 375],
      [844, 390],
      [932, 430],
    ]) {
      const tall = fitBox(1080, 1920, width, height).height;
      expect((height - tall) / 2).toBeGreaterThanOrEqual(FIT.landscapeChrome);
    }
    // Upright, and on a desktop, the share of the height is unchanged.
    expect(fitBox(1080, 1920, 390, 480).height).toBe(Math.round(480 * 0.8));
    expect(fitBox(1080, 1920, 1440, 900).height).toBe(720);
  });
});

describe("boxInsideViewport", () => {
  it("accepts a fully visible tile and rejects every clipped edge", () => {
    const viewport = { width: 1440, height: 860 };
    const box = { left: 100, top: 100, width: 108, height: 70 };

    expect(boxInsideViewport(box, viewport.width, viewport.height)).toBe(true);
    expect(
      boxInsideViewport({ ...box, left: -1 }, viewport.width, viewport.height),
    ).toBe(false);
    expect(
      boxInsideViewport({ ...box, top: -1 }, viewport.width, viewport.height),
    ).toBe(false);
    expect(
      boxInsideViewport(
        { ...box, left: 1333 },
        viewport.width,
        viewport.height,
      ),
    ).toBe(false);
    expect(
      boxInsideViewport({ ...box, top: 791 }, viewport.width, viewport.height),
    ).toBe(false);
  });

  it("accepts a tile flush with the viewport edge", () => {
    expect(
      boxInsideViewport(
        { left: 0, top: 0, width: 1440, height: 860 },
        1440,
        860,
      ),
    ).toBe(true);
  });
});

describe("pickCloseTarget", () => {
  // Host-local rects in a 1408x828 panel (a 1440x860 window, 16px inset).
  const W = 1408;
  const H = 828;
  type P = { id: string; rect: { left: number; top: number; width: number; height: number } };
  const plane = (id: string, left: number, top: number): P => ({
    id,
    rect: { left, top, width: 108, height: 70 },
  });
  const rectOf = (p: P) => p.rect;

  it("keeps the opened tile when it is fully on screen", () => {
    const opened = plane("opened", 600, 400);
    const other = plane("other", 100, 100);
    expect(
      pickCloseTarget(opened, [opened, other], other, rectOf, W, H),
    ).toEqual({ target: opened, recentre: false });
  });

  it("judges visibility in host space: a tile in the panel's last 16px is inside", () => {
    // Right edge at 1400 and bottom at 820 sit inside the 1408x828 host. The
    // old check added the 16px host offset and rejected this tile.
    const opened = plane("opened", 1292, 750);
    expect(pickCloseTarget(opened, [opened], null, rectOf, W, H)).toEqual({
      target: opened,
      recentre: false,
    });
  });

  it("falls back to the largest fully visible copy when the opened tile is clipped", () => {
    const opened = plane("opened", -20, 400);
    const small = { id: "small", rect: { left: 50, top: 50, width: 40, height: 30 } };
    const big = plane("big", 700, 300);
    expect(
      pickCloseTarget(opened, [opened, small, big], opened, rectOf, W, H),
    ).toEqual({ target: big, recentre: false });
  });

  it("ignores an opened plane that is not a copy of the stepped-to item", () => {
    const opened = plane("opened", 600, 400);
    const copy = plane("copy", 200, 200);
    expect(pickCloseTarget(opened, [copy], copy, rectOf, W, H)).toEqual({
      target: copy,
      recentre: false,
    });
  });

  it("re-centres the nearest copy when every copy is off screen", () => {
    const near = plane("near", W - 50, 300);
    const far = plane("far", -500, -500);
    expect(pickCloseTarget(null, [far, near], near, rectOf, W, H)).toEqual({
      target: near,
      recentre: true,
    });
  });

  it("falls back to the opened tile when there is no copy at all", () => {
    const opened = plane("opened", -200, 0);
    expect(pickCloseTarget(opened, [], null, rectOf, W, H)).toEqual({
      target: opened,
      recentre: true,
    });
    expect(pickCloseTarget(null, [], null, rectOf, W, H)).toBeNull();
  });
});

describe("resolveRebindIndices", () => {
  it("re-binds the plane and target by their own indices", () => {
    expect(resolveRebindIndices(4, 9, 4)).toEqual({ index: 4, targetIndex: 9 });
  });

  it("uses the transition index when the plane was dropped", () => {
    expect(resolveRebindIndices(null, null, 7)).toEqual({
      index: 7,
      targetIndex: 7,
    });
  });

  it("targets the opened index when no close target was set", () => {
    expect(resolveRebindIndices(3, null, 3)).toEqual({
      index: 3,
      targetIndex: 3,
    });
  });

  it("returns no index for an idle transition index", () => {
    expect(resolveRebindIndices(null, null, -1)).toEqual({
      index: null,
      targetIndex: null,
    });
  });
});

describe("viewerOpenNeedsFrames", () => {
  it("idles after the grid fade, before the viewer can be ready", () => {
    expect(viewerOpenNeedsFrames(0)).toBe(true);
    expect(viewerOpenNeedsFrames(TRANSITION.fadeOutMs - 1)).toBe(true);
    expect(viewerOpenNeedsFrames(TRANSITION.fadeOutMs)).toBe(false);
    expect(viewerOpenNeedsFrames(8000)).toBe(false);
  });
});
