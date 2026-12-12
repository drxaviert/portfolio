import { fireEvent, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoMedia } from "@/lib/media-types";
import { MediaVideo } from "./media-video";

const media: VideoMedia = {
  id: "test-video-0000000000",
  kind: "video",
  width: 1920,
  height: 1080,
  alt: "Test video",
  caption: "Test",
  createdAt: "2026-11-24T00:00:00.000Z",
  original: "test.webm",
  mp4: { url: "https://media.example.com/test/video.mp4", bytes: 1000 },
  hls: {
    url: "https://media.example.com/test/hls/master.m3u8",
    bytes: 2000,
    levels: [{ height: 1080, bandwidth: 5_000_000 }],
  },
  poster: {
    avif: "https://media.example.com/test/poster.avif",
    jpg: "https://media.example.com/test/poster.jpg",
  },
  duration: 30,
  hasAudio: true,
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.clearAllMocks();
  Object.defineProperty(HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: vi.fn().mockResolvedValue(undefined),
  });
  Object.defineProperty(HTMLMediaElement.prototype, "pause", {
    configurable: true,
    value: vi.fn(),
  });
});

describe("MediaVideo", () => {
  it("loopMuted ignores HLS and renders a silent looping MP4 without controls", () => {
    const { container } = render(
      <MediaVideo media={media} alt={media.alt} loopMuted viewerOwned />,
    );
    const video = container.querySelector("video");
    const sources = [...container.querySelectorAll("source")];

    expect(video?.muted).toBe(true);
    expect(video?.loop).toBe(true);
    expect(video?.controls).toBe(false);
    expect(video?.autoplay).toBe(true);
    expect(video?.getAttribute("preload")).toBe("auto");
    expect(sources).toHaveLength(1);
    expect(sources[0].getAttribute("src")).toBe(media.mp4.url);
    expect(sources[0].getAttribute("type")).toBe("video/mp4");
  });

  it("fetches the viewer clip in CORS mode unless the viewer opts out", () => {
    const cors = render(
      <MediaVideo media={media} alt="" loopMuted viewerOwned />,
    );

    expect(cors.container.querySelector("video")?.crossOrigin).toBe(
      "anonymous",
    );
    cors.unmount();

    const plain = render(
      <MediaVideo media={media} alt="" loopMuted corsMedia={false} />,
    );

    expect(plain.container.querySelector("video")?.crossOrigin).toBeNull();
  });

  it("keeps the adaptive HLS contract outside the canvas viewer", () => {
    const { container } = render(<MediaVideo media={media} alt={media.alt} />);
    const video = container.querySelector("video");

    expect(video?.controls).toBe(true);
    expect(video?.loop).toBe(false);
    expect(video?.muted).toBe(true);
  });

  it("draws the transport only when asked, with mute gated on audio", () => {
    const mp4Only = { ...media, hls: undefined };
    const plain = render(<MediaVideo media={mp4Only} alt="" />);
    expect(plain.container.querySelector(".video-controls")).toBeNull();
    plain.unmount();

    const withBar = render(<MediaVideo media={mp4Only} alt="" controls />);
    expect(withBar.getByRole("slider", { name: "Volume" })).toBeTruthy();
    expect(withBar.getByRole("button", { name: "Unmute" })).toBeTruthy();
    withBar.unmount();

    const silent = render(
      <MediaVideo media={{ ...mp4Only, hasAudio: false }} alt="" controls />,
    );
    expect(silent.queryByRole("button", { name: "Unmute" })).toBeNull();
  });

  it("starts a controlled clip muted, shares an unmute, and forgets it once all copies leave", async () => {
    const mp4Only = { ...media, hls: undefined };
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const inline = render(<MediaVideo media={mp4Only} alt="" controls />);
    const video = inline.container.querySelector("video")!;
    expect(video.muted).toBe(true);

    fireEvent.click(
      inline.container.querySelector('button[aria-label="Unmute"]')!,
    );
    expect(video.muted).toBe(false);
    fireEvent(video, new Event("volumechange"));
    expect(
      inline.container.querySelector('button[aria-label="Mute"]'),
    ).not.toBeNull();

    // The lightbox copy opens as the inline clip sounds.
    const box = render(
      <MediaVideo media={mp4Only} alt="" controls loopMuted />,
    );
    expect(box.container.querySelector("video")?.muted).toBe(false);
    box.unmount();
    expect(video.muted).toBe(false);

    inline.unmount();
    const again = render(<MediaVideo media={mp4Only} alt="" controls />);
    expect(again.container.querySelector("video")?.muted).toBe(true);
    expect(
      again.container.querySelector('button[aria-label="Unmute"]'),
    ).not.toBeNull();
    again.unmount();
    vi.unstubAllGlobals();
  });

  it("a refused play() on a controlled clip stays paused, muted and raises the bar", async () => {
    const mp4Only = { ...media, hls: undefined };
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
          queueMicrotask(() => cb([{ isIntersecting: true }]));
        }
        observe() {}
        disconnect() {}
      },
    );
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    play.mockRejectedValue(new DOMException("blocked", "NotAllowedError"));

    const { container } = render(
      <MediaVideo media={mp4Only} alt="" controls />,
    );
    const video = container.querySelector("video");
    await waitFor(() =>
      expect(container.querySelector("[data-needs-gesture]")).not.toBeNull(),
    );

    expect(play).toHaveBeenCalled();
    expect(video?.muted).toBe(true);
    expect(
      container
        .querySelector(".video-controls-button")
        ?.getAttribute("aria-label"),
    ).toBe("Play video");
    vi.unstubAllGlobals();
  });

  it("a gesture while the lightbox copy is mounted does not restart the inline clip", async () => {
    const mp4Only = { ...media, hls: undefined };
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
          queueMicrotask(() => cb([{ isIntersecting: true }]));
        }
        observe() {}
        disconnect() {}
      },
    );
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    play.mockRejectedValue(new DOMException("blocked", "NotAllowedError"));
    const inline = render(<MediaVideo media={mp4Only} alt="" controls />);
    await waitFor(() => expect(play).toHaveBeenCalled());

    play.mockClear();
    play.mockResolvedValue(undefined);
    const box = render(
      <MediaVideo media={mp4Only} alt="" controls loopMuted />,
    );
    const callsBefore = play.mock.calls.length;

    document.dispatchEvent(new Event("pointerdown"));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(play.mock.calls.length).toBe(callsBefore);

    box.unmount();
    // Closing hands the decision back: the inline clip re-checks and plays.
    await waitFor(() =>
      expect(play.mock.calls.length).toBeGreaterThan(callsBefore),
    );
    inline.unmount();
    vi.unstubAllGlobals();
  });

  it("a clip without the opt-in keeps its muted loop", () => {
    const mp4Only = { ...media, hls: undefined };
    const { container } = render(<MediaVideo media={mp4Only} alt="" />);
    const video = container.querySelector("video");

    expect(video?.muted).toBe(true);
    expect(video?.loop).toBe(true);
    expect(container.querySelector(".video-controls")).toBeNull();
  });

  it("holds the viewer clip paused until the open flight lands", () => {
    const { container, rerender } = render(
      <MediaVideo
        media={media}
        alt={media.alt}
        loopMuted
        viewerOwned
        deferPlayback
      />,
    );
    const video = container.querySelector("video");
    const play = vi.mocked(HTMLMediaElement.prototype.play);

    expect(video?.autoplay).toBe(false);
    expect(play).not.toHaveBeenCalled();

    video?.dispatchEvent(new Event("canplay"));
    expect(play).not.toHaveBeenCalled();

    rerender(
      <MediaVideo
        media={media}
        alt={media.alt}
        loopMuted
        viewerOwned
        deferPlayback={false}
      />,
    );

    expect(play).toHaveBeenCalledTimes(1);
  });
});
