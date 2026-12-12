import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearFrames,
  Face,
  hasFrame,
  rememberTime,
  resetClip,
  resumeTime,
} from "./face";

/**
 * pf-3x9.59: a clip that stops holds its last frame on a canvas instead of
 * falling back to the poster (the clip's first frame), and keeps showing it over
 * a resumed clip until that has painted.
 */
describe("Face held frame", () => {
  const draws: unknown[][] = [];
  let clip = "https://r2.example/held.mp4";

  beforeEach(() => {
    vi.useFakeTimers();
    // resumeAt is module state: a clip of its own per test.
    clip = `https://r2.example/held-${Math.random()}.mp4`;
    draws.length = 0;
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(20);
    // Mid-clip: a clip still on its first frame holds nothing (see the test below).
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(
      3.5,
    );
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(
      4,
    );
    vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(
      1920,
    );
    vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(
      1080,
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        ({
          drawImage: (...args: unknown[]) => draws.push(args),
        }) as unknown as CanvasRenderingContext2D,
    );
  });

  afterEach(() => {
    clearFrames();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const face = (playing: boolean) => (
    <Face
      title="A"
      cover={{ poster: "/p.jpg", video: clip }}
      playing={playing}
      main
      hold
    />
  );
  const held = (root: HTMLElement) =>
    root.querySelector<HTMLCanvasElement>("canvas.fc-held")!;

  it("draws the clip's frame, capped in size, when it stops, and shows it", () => {
    const view = render(face(true));
    expect(held(view.container).hidden).toBe(true);
    expect(hasFrame(clip)).toBe(false);

    view.rerender(face(false));

    expect(view.container.querySelector("video")).toBeNull();
    expect(hasFrame(clip)).toBe(true);
    // Drawn from the unmounting <video>, at most 960 wide (jsdom has no layout).
    expect(draws.some((args) => args[0] instanceof HTMLVideoElement)).toBe(
      true,
    );
    const canvas = held(view.container);
    expect(canvas.hidden).toBe(false);
    expect(canvas.width).toBe(960);
    expect(canvas.height).toBe(540);
    view.unmount();
  });

  it("keeps it over the resumed clip until the clip has painted, then hides it", () => {
    rememberTime(clip, 8);
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(
      8,
    );
    const view = render(face(true));
    view.rerender(face(false));
    view.rerender(face(true));

    const video = view.container.querySelector("video")!;
    expect(held(view.container).hidden).toBe(false);

    // Landed at the saved time (the URL fragment) and playing, not yet settled.
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(
      8.1,
    );
    act(() => {
      video.dispatchEvent(new Event("playing"));
    });
    expect(held(view.container).hidden).toBe(false);

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(held(view.container).hidden).toBe(true);

    // Leaving again holds a fresh frame.
    view.rerender(face(false));
    expect(held(view.container).hidden).toBe(false);
    view.unmount();
  });

  it("holds nothing for a clip still on its first frame: the poster is that frame (pf-3x9.115.10)", () => {
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(
      0,
    );
    const view = render(face(true));
    view.rerender(face(false));

    expect(draws).toHaveLength(0);
    expect(hasFrame(clip)).toBe(false);
    expect(held(view.container).hidden).toBe(true);
    view.unmount();
  });

  it("a clip reset while still mounted does not draw its frame back (pf-3x9.115.10)", () => {
    const view = render(face(true));

    act(() => resetClip(clip));
    view.rerender(face(false));

    expect(hasFrame(clip)).toBe(false);
    expect(held(view.container).hidden).toBe(true);

    // Playing again lifts the discard: the next stop holds a frame as usual.
    view.rerender(face(true));
    view.rerender(face(false));
    expect(hasFrame(clip)).toBe(true);
    view.unmount();
  });

  it("does not hold a frame for a clip that never loaded", () => {
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(
      0,
    );
    const view = render(face(true));
    view.rerender(face(false));

    expect(hasFrame(clip)).toBe(false);
    expect(held(view.container).hidden).toBe(true);
    view.unmount();
  });

  it("resetClip puts a stopped clip back at its start (pf-3x9.101)", () => {
    const view = render(face(true));
    view.rerender(face(false));
    expect(hasFrame(clip)).toBe(true);
    expect(held(view.container).hidden).toBe(false);

    act(() => resetClip(clip));

    expect(hasFrame(clip)).toBe(false);
    expect(resumeTime(clip)).toBe(0);
    expect(held(view.container).hidden).toBe(true);
    view.unmount();
  });

  it("releases every held frame", () => {
    const view = render(face(true));
    view.rerender(face(false));
    expect(hasFrame(clip)).toBe(true);

    clearFrames();

    expect(hasFrame(clip)).toBe(false);
    view.unmount();
  });
});
