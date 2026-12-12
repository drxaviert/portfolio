import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRef } from "react";
import { act, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONTROLS_INTRO_MS } from "./controls-intro";
import { VideoControls } from "./video-controls";

let intersect: (ratio: number) => void;
let observers: IntersectionObserverCallback[] = [];
const RealObserver = globalThis.IntersectionObserver;

beforeEach(() => {
  vi.useFakeTimers();
  observers = [];
  globalThis.IntersectionObserver = class {
    constructor(callback: IntersectionObserverCallback) {
      // Every observer on the bar hears it (the intro and the progress loop).
      const prev = observers.length ? intersect : () => {};
      observers.push(callback);
      intersect = (ratio) => {
        prev(ratio);
        act(() => {
          callback(
            [
              { isIntersecting: ratio > 0, intersectionRatio: ratio },
            ] as IntersectionObserverEntry[],
            this as unknown as IntersectionObserver,
          );
        });
      };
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

/** An ancestor animation that ends after `endTime`, or never. */
function animate(node: HTMLElement, endTime: number) {
  const state = { playState: "running" };
  node.getAnimations = () => [
    {
      get playState() {
        return state.playState;
      },
      effect: { getComputedTiming: () => ({ endTime }) },
    } as unknown as Animation,
  ];
  return state;
}

describe("controls intro (pf-3x9.107)", () => {
  it("is up in the server markup, before any script runs", () => {
    const html = renderToString(
      <VideoControls
        videoRef={createRef<HTMLVideoElement>()}
        onHold={() => {}}
        duration={30}
        hasAudio
        label="clip"
      />,
    );
    expect(html).toContain('data-intro="true"');
  });

  it("is up from the first frame, with nothing to wait for", () => {
    expect(setup().up()).toBe(true);
    expect(setup({ phase: "opening" }).up()).toBe(true);
  });

  it("does not count down until the clip plays and the bar is on screen", async () => {
    const clip = setup();
    await wait(10_000);
    expect(clip.up()).toBe(true);
    intersect(1);
    await wait(10_000);
    expect(clip.up()).toBe(true);
    clip.play();
    await wait(CONTROLS_INTRO_MS);
    expect(clip.up()).toBe(false);
  });

  it("does not count down for a bar that is only partly on screen", async () => {
    const clip = setup();
    clip.play();
    intersect(0.4);
    await wait(10_000);
    expect(clip.up()).toBe(true);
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

  it("starts the count over when the clip leaves the screen before the end", async () => {
    const clip = setup();
    clip.play();
    intersect(1);
    await wait(1000);
    intersect(0);
    await wait(10_000);
    expect(clip.up()).toBe(true);
    intersect(1);
    await wait(CONTROLS_INTRO_MS - 1);
    expect(clip.up()).toBe(true);
    await wait(1);
    expect(clip.up()).toBe(false);
  });

  it("keeps counting through a pause", async () => {
    const clip = setup();
    clip.play();
    intersect(1);
    await wait(1000);
    clip.pause();
    await wait(CONTROLS_INTRO_MS - 1000);
    expect(clip.up()).toBe(false);
  });

  it("gives the full duration after the drawer lands", async () => {
    const clip = setup({ phase: "opening" });
    clip.play();
    intersect(1);
    await wait(2000);
    clip.layer.dataset.phase = "open";
    await wait(CONTROLS_INTRO_MS - 1);
    expect(clip.up()).toBe(true);
    await wait(101);
    expect(clip.up()).toBe(false);
  });

  it("gives the full duration after an entrance above the clip ends", async () => {
    const clip = setup();
    const entrance = animate(clip.layer, 900);
    clip.play();
    intersect(1);
    await wait(900);
    entrance.playState = "finished";
    await wait(CONTROLS_INTRO_MS - 1);
    expect(clip.up()).toBe(true);
    await wait(101);
    expect(clip.up()).toBe(false);
  });

  it("does not wait for an animation that never ends", async () => {
    const clip = setup();
    animate(clip.layer, Infinity);
    clip.play();
    intersect(1);
    await wait(CONTROLS_INTRO_MS);
    expect(clip.up()).toBe(false);
  });

  it("stays hidden while the drawer closes, and is back for a re-open without a remount", async () => {
    const clip = setup({ phase: "open" });
    clip.play();
    intersect(1);
    await wait(CONTROLS_INTRO_MS);
    clip.layer.dataset.phase = "closing";
    await wait(0);
    expect(clip.up()).toBe(false);
    clip.layer.dataset.phase = "opening";
    await wait(0);
    expect(clip.up()).toBe(true);
    clip.layer.dataset.phase = "open";
    await wait(CONTROLS_INTRO_MS + 100);
    expect(clip.up()).toBe(false);
  });

  it("does not vanish mid-exit when closed during the intro", async () => {
    const clip = setup({ phase: "open" });
    clip.play();
    intersect(1);
    await wait(1000);
    clip.layer.dataset.phase = "closing";
    await wait(10_000);
    expect(clip.up()).toBe(true);
  });

  it("leaves no timer behind on unmount", () => {
    const clip = setup();
    clip.play();
    intersect(1);
    clip.view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is a plain reveal rule, so the existing fade hides it", () => {
    const css = readFileSync(join(__dirname, "video-controls.css"), "utf8");
    expect(css).toContain('.video-controls[data-intro="true"]');
  });
});
