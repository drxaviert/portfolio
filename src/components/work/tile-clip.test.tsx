import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MediaThumb } from "@/lib/media-types";
import { CLIP_INTENT_MS, forgetClips, TileClip } from "./tile-clip";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  forgetClips();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function play(thumb: Partial<MediaThumb>) {
  const { container } = render(
    <TileClip
      active
      video={{
        src: "/a.mp4",
        poster: "/a.jpg",
        width: 16,
        height: 9,
        thumb: { url: "/thumbs/a.webp", width: 384, height: 216, ...thumb },
      }}
    />,
  );
  act(() => void vi.advanceTimersByTime(CLIP_INTENT_MS));
  const video = container.querySelector("video")!;
  const at = (seconds: number) => {
    video.currentTime = seconds;
    fireEvent.timeUpdate(video);
    return video.hasAttribute("data-shown");
  };
  return { video, at };
}

it("starts on the second the still was taken from", () => {
  expect(play({ at: 5.3 }).video.getAttribute("src")).toBe("/a.mp4#t=5.3");
  expect(play({}).video.getAttribute("src")).toBe("/a.mp4");
});

it("keeps the still up over the blank ends of a loop", () => {
  const { at } = play({ loop: { from: 1, to: 6 } });

  expect(at(5)).toBe(true);
  // It fades to the still before the last picture goes.
  expect(at(5.9)).toBe(false);
  expect(at(0.5)).toBe(false);
  expect(at(1)).toBe(true);
});

it("plays a clip without blank ends straight through", () => {
  const { at } = play({});

  expect(at(0)).toBe(true);
  expect(at(100)).toBe(true);
});

describe("left and hovered again", () => {
  const FADE_MS = 200;
  const drawn = vi.fn();
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  beforeEach(() => {
    drawn.mockClear();
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(
      4,
    );
    vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(
      854,
    );
    vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(
      480,
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: drawn,
    } as unknown as CanvasRenderingContext2D);
  });

  function tile(thumb: Partial<MediaThumb> = {}) {
    const video = {
      src: "/a.mp4",
      poster: "/a.jpg",
      width: 16,
      height: 9,
      thumb: {
        url: "/thumbs/a.webp",
        width: 384,
        height: 216,
        at: 5.3,
        ...thumb,
      },
    };
    const view = render(<TileClip active={false} video={video} />);
    const clip = () => view.container.querySelector("video");
    return {
      clip,
      held: () =>
        view.container.querySelector("canvas")!.hasAttribute("data-held"),
      hover: () => view.rerender(<TileClip active video={video} />),
      leave: () => view.rerender(<TileClip active={false} video={video} />),
      /** The clip paints a frame at this second. */
      paint(seconds: number) {
        clip()!.currentTime = seconds;
        fireEvent.timeUpdate(clip()!);
      },
      gone: view.unmount,
    };
  }

  /** Hovered until it plays, and left at `seconds`. */
  function leftAt(seconds: number, thumb?: Partial<MediaThumb>) {
    const it = tile(thumb);
    it.hover();
    wait(CLIP_INTENT_MS);
    it.paint(5.3);
    it.paint(seconds);
    it.leave();
    return it;
  }

  it("stays on the frame it was left on and goes on from there", () => {
    const { clip, held, hover, paint } = leftAt(8.25);
    // Paused where it is, still up, until the canvas has the frame.
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    expect(clip()).toHaveAttribute("data-shown", "fade");
    expect(held()).toBe(false);

    wait(FADE_MS);
    expect(clip()).toBeNull();
    expect(held()).toBe(true);
    expect(drawn).toHaveBeenCalledTimes(1);

    hover();
    wait(CLIP_INTENT_MS);
    expect(clip()).toHaveAttribute("src", "/a.mp4#t=8.25");
    // Covered until it has painted, then a cut: the picture is the same.
    expect(clip()).not.toHaveAttribute("data-shown");
    expect(held()).toBe(true);
    paint(8.25);
    expect(clip()).toHaveAttribute("data-shown", "cut");
    expect(held()).toBe(false);
  });

  it("carries on with the same video when it is back at once", () => {
    const { clip, hover } = leftAt(8.25);
    const before = clip();
    wait(FADE_MS - 1);
    hover();
    wait(CLIP_INTENT_MS);
    expect(clip()).toBe(before);
    expect(clip()).toHaveAttribute("src", "/a.mp4#t=5.3");
  });

  it("keeps its place when it is left before it has come back", () => {
    const { clip, held, hover, leave } = leftAt(8.25);
    wait(FADE_MS);
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();

    hover();
    wait(CLIP_INTENT_MS - 1);
    leave();
    wait(1000);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();

    hover();
    wait(CLIP_INTENT_MS);
    leave();
    wait(0);
    expect(clip()).toBeNull();
    expect(held()).toBe(true);

    hover();
    wait(CLIP_INTENT_MS);
    expect(clip()).toHaveAttribute("src", "/a.mp4#t=8.25");
  });

  it("is as it was left when the tile is mounted again", () => {
    const first = leftAt(8.25);
    first.gone();
    const again = tile();
    expect(again.held()).toBe(true);
    again.hover();
    wait(CLIP_INTENT_MS);
    expect(again.clip()).toHaveAttribute("src", "/a.mp4#t=8.25");
  });

  it("starts from the still when left where the still is up", () => {
    const { clip, held, hover } = leftAt(9.9, { loop: { from: 1, to: 10 } });
    expect(clip()).not.toHaveAttribute("data-shown");
    wait(FADE_MS);
    expect(clip()).toBeNull();
    expect(held()).toBe(false);
    hover();
    wait(CLIP_INTENT_MS);
    expect(clip()).toHaveAttribute("src", "/a.mp4#t=5.3");
  });
});
