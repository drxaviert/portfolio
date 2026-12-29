import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MediaThumb } from "@/lib/media-types";
import { CLIP_INTENT_MS, TileClip } from "./tile-clip";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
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
