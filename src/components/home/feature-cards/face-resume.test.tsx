import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Face, rememberTime, resumeTime } from "./face";

/**
 * pf-3x9.54: a clip from a remote host mounts with nothing loaded, and the
 * browser may drop a seek made before it can play. The element here answers
 * like that: it reports its length at once but takes a seek only once it is
 * marked seekable (the `canplay` below), and keeps 0 until then.
 */
describe("Face video resume on a clip that is not seekable yet", () => {
  const times = new WeakMap<HTMLVideoElement, number>();
  const seekable = new WeakSet<HTMLVideoElement>();

  afterEach(() => vi.restoreAllMocks());

  function stubLateMedia(readyState = 0) {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(20);
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(
      readyState,
    );
    vi.spyOn(
      HTMLMediaElement.prototype,
      "currentTime",
      "get",
    ).mockImplementation(function (this: HTMLVideoElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(
      HTMLMediaElement.prototype,
      "currentTime",
      "set",
    ).mockImplementation(function (this: HTMLVideoElement, value: number) {
      if (seekable.has(this)) times.set(this, value);
    });
  }

  const face = (video: string) => (
    <Face title="A" cover={{ poster: "/p.jpg", video }} playing main />
  );

  it("starts the clip at the saved time through the URL, before any seek", () => {
    stubLateMedia();
    const clip = "https://r2.example/url.mp4";
    rememberTime(clip, 11.5);
    const view = render(face(clip));

    expect(view.container.querySelector("video")?.getAttribute("src")).toBe(
      `${clip}#t=11.50`,
    );
    view.unmount();
  });

  it("repeats a seek the browser dropped until the clip can take it", () => {
    stubLateMedia();
    const clip = "https://r2.example/late.mp4";
    rememberTime(clip, 9);
    const view = render(face(clip));
    const video = view.container.querySelector("video")!;

    act(() => {
      video.dispatchEvent(new Event("loadedmetadata"));
    });
    expect(times.get(video) ?? 0).toBe(0);

    seekable.add(video);
    act(() => {
      video.dispatchEvent(new Event("canplay"));
    });
    expect(times.get(video)).toBe(9);

    // Landed: later events leave the playing clip alone.
    times.set(video, 10.2);
    act(() => {
      video.dispatchEvent(new Event("playing"));
    });
    expect(times.get(video)).toBe(10.2);
    view.unmount();
  });

  it("keeps the saved time when the card leaves before the seek ever held", () => {
    stubLateMedia();
    const clip = "https://r2.example/early-exit.mp4";
    rememberTime(clip, 6);
    const view = render(face(clip));
    const video = view.container.querySelector("video")!;

    // Never seekable, so it has played from 0 for a moment.
    times.set(video, 0.4);
    act(() => {
      video.dispatchEvent(new Event("timeupdate"));
    });
    view.unmount();

    expect(resumeTime(clip)).toBe(6);
  });

  it("records the time while it plays, not only when it unmounts", () => {
    stubLateMedia(1);
    const clip = "https://r2.example/tracked.mp4";
    const view = render(face(clip));
    const video = view.container.querySelector("video")!;

    times.set(video, 4.5);
    act(() => {
      video.dispatchEvent(new Event("timeupdate"));
    });
    // Read back as 0 once the element is being torn down.
    times.set(video, 0);
    view.unmount();

    expect(resumeTime(clip)).toBe(4.5);
  });

  it("does not seek past the end of the clip", () => {
    stubLateMedia(1);
    const clip = "https://r2.example/short.mp4";
    rememberTime(clip, 30);
    const view = render(face(clip));
    const video = view.container.querySelector("video")!;
    seekable.add(video);
    act(() => {
      video.dispatchEvent(new Event("canplay"));
    });

    expect(times.get(video) ?? 0).toBe(0);
    view.unmount();
  });
});
