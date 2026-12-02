import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ImageMedia } from "@/lib/media-types";
import { MediaZoom } from "./media-zoom";

const media: ImageMedia = {
  id: "test-image-0000000000",
  kind: "image",
  width: 1600,
  height: 900,
  alt: "A test frame",
  caption: "Test",
  createdAt: "2026-12-02T00:00:00.000Z",
  original: "test.png",
  lqip: "",
  sources: [
    { format: "webp", width: 640, url: "https://media.example.com/t/640.webp" },
    { format: "webp", width: 1600, url: "https://media.example.com/t/1600.webp" },
  ],
};

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

function setup() {
  return render(
    <MediaZoom media={media} alt={media.alt}>
      <div className="media" data-testid="thumb" />
    </MediaZoom>,
  );
}

describe("MediaZoom", () => {
  it("opens a lightbox from the thumbnail button and names it", () => {
    setup();

    expect(document.querySelector("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /enlarge image/i }));

    const dialog = document.querySelector("dialog");
    expect(dialog).not.toBeNull();
    expect(dialog?.querySelector("img")?.getAttribute("src")).toContain("t/");
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("takes Escape before the drawer does", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: /enlarge image/i }));

    const event = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it("closes from the Close button and returns focus to the thumbnail", async () => {
    setup();
    const opener = screen.getByRole("button", { name: /enlarge image/i });
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    await vi.waitFor(() => expect(document.querySelector("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
  });
});

describe("MediaZoom with a video", () => {
  it("opens the clip as a muted loop with no controls", () => {
    render(
      <MediaZoom
        media={{
          id: "test-video-0000000000",
          kind: "video",
          width: 1920,
          height: 1080,
          alt: "A test clip",
          caption: "Test",
          createdAt: "2026-12-02T00:00:00.000Z",
          original: "test.mp4",
          mp4: { url: "https://media.example.com/t/video.mp4", bytes: 1 },
          poster: {
            avif: "https://media.example.com/t/poster.avif",
            jpg: "https://media.example.com/t/poster.jpg",
          },
          duration: 5,
          hasAudio: false,
        }}
        alt="A test clip"
      >
        <div className="media" />
      </MediaZoom>,
    );

    fireEvent.click(screen.getByRole("button", { name: /enlarge video/i }));

    const video = document.querySelector("dialog video");
    expect(video).not.toBeNull();
    expect(video?.hasAttribute("controls")).toBe(false);
    expect(video?.hasAttribute("loop")).toBe(true);
  });
});
