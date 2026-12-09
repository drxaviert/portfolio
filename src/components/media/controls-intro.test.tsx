import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRef } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONTROLS_INTRO_MS } from "./controls-intro";
import { VideoControls } from "./video-controls";

let intersect: (ratio: number) => void;
const RealObserver = globalThis.IntersectionObserver;

beforeEach(() => {
  vi.useFakeTimers();
  globalThis.IntersectionObserver = class {
    constructor(callback: IntersectionObserverCallback) {
      intersect = (ratio) =>
        act(() => {
          callback(
            [
              { isIntersecting: ratio > 0, intersectionRatio: ratio },
            ] as IntersectionObserverEntry[],
            this as unknown as IntersectionObserver,
          );
        });
    }
    observe() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
});

afterEach(() => {
  globalThis.IntersectionObserver = RealObserver;
  vi.useRealTimers();
});

function setup({ phase }: { phase?: string } = {}) {
  const video = document.createElement("video");
  const state = { paused: true, readyState: 0 };
  Object.defineProperty(video, "paused", { get: () => state.paused });
  Object.defineProperty(video, "readyState", { get: () => state.readyState });
  const ref = createRef<HTMLVideoElement>();
  (ref as { current: HTMLVideoElement | null }).current = video;

  const layer = document.createElement("div");
  if (phase) {
    layer.className = "wd-expand-layer";
    layer.dataset.phase = phase;
  }
  document.body.append(layer);

  const view = render(
    <VideoControls
      videoRef={ref}
      onHold={() => {}}
      duration={30}
      hasAudio
      label="clip"
    />,
    { container: layer },
  );
  const bar = layer.querySelector(".video-controls") as HTMLElement;

  return {
    view,
    bar,
    layer,
    up: () => bar.getAttribute("data-intro") === "true",
    play() {
      state.paused = false;
      state.readyState = 4;
      act(() => void video.dispatchEvent(new Event("playing")));
    },
    pause() {
      state.paused = true;
      act(() => void video.dispatchEvent(new Event("pause")));
    },
  };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("controls intro (pf-3x9.107)", () => {
  it("waits for both the clip playing and the bar on screen", async () => {
    const clip = setup();
    await wait(10_000);
    expect(clip.up()).toBe(false);
    intersect(1);
    await wait(10_000);
    expect(clip.up()).toBe(false);
    clip.play();
    expect(clip.up()).toBe(true);
  });

  it("does not start for a bar that is only partly on screen", () => {
    const clip = setup();
    clip.play();
    intersect(0.4);
    expect(clip.up()).toBe(false);
  });

  it("holds for the shared duration, then hides and never replays", async () => {
    const clip = setup();
    clip.play();
    intersect(1);
    await wait(CONTROLS_INTRO_MS - 1);
    expect(clip.up()).toBe(true);
    await wait(1);
    expect(clip.up()).toBe(false);
    intersect(0);
    intersect(1);
    clip.play();
    expect(clip.up()).toBe(false);
  });

  it("starts over when the clip leaves the screen before it ran out", async () => {
    const clip = setup();
    clip.play();
    intersect(1);
    await wait(1000);
    intersect(0);
    expect(clip.up()).toBe(false);
    intersect(1);
    await wait(CONTROLS_INTRO_MS - 1);
    expect(clip.up()).toBe(true);
    await wait(1);
    expect(clip.up()).toBe(false);
  });

  it("keeps its clock through a pause", async () => {
    const clip = setup();
    clip.play();
    intersect(1);
    await wait(1000);
    clip.pause();
    expect(clip.up()).toBe(true);
    await wait(CONTROLS_INTRO_MS - 1000);
    expect(clip.up()).toBe(false);
  });

  it("waits for the drawer to land", async () => {
    const clip = setup({ phase: "opening" });
    clip.play();
    intersect(1);
    await wait(2000);
    expect(clip.up()).toBe(false);
    clip.layer.dataset.phase = "open";
    await wait(100);
    expect(clip.up()).toBe(true);
  });

  it("waits for an entrance animation above the clip to finish", async () => {
    const clip = setup();
    let playState = "running";
    clip.layer.getAnimations = () => [
      {
        get playState() {
          return playState;
        },
        effect: { getComputedTiming: () => ({ endTime: 900 }) },
      } as unknown as Animation,
    ];
    clip.play();
    intersect(1);
    await wait(900);
    expect(clip.up()).toBe(false);
    playState = "finished";
    await wait(100);
    expect(clip.up()).toBe(true);
  });

  it("ignores an animation that never ends", () => {
    const clip = setup();
    clip.layer.getAnimations = () => [
      {
        playState: "running",
        effect: { getComputedTiming: () => ({ endTime: Infinity }) },
      } as unknown as Animation,
    ];
    clip.play();
    intersect(1);
    expect(clip.up()).toBe(true);
  });

  it("plays again after the drawer closes and re-opens without a remount", async () => {
    const clip = setup({ phase: "open" });
    clip.play();
    intersect(1);
    await wait(CONTROLS_INTRO_MS);
    expect(clip.up()).toBe(false);
    clip.layer.dataset.phase = "closing";
    await wait(0);
    clip.layer.dataset.phase = "open";
    await wait(0);
    expect(clip.up()).toBe(true);
  });

  it("leaves no timer behind on unmount", async () => {
    const clip = setup();
    clip.play();
    intersect(1);
    clip.view.unmount();
    expect(clip.bar.hasAttribute("data-intro")).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is a plain reveal rule, so the existing fade hides it", () => {
    const css = readFileSync(join(__dirname, "video-controls.css"), "utf8");
    expect(css).toContain('.video-controls[data-intro="true"]');
  });
});
