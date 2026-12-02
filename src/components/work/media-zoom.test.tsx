import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ImageMedia } from "@/lib/media-types";
import { MediaZoom, MediaZoomProvider } from "./media-zoom";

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
    {
      format: "webp",
      width: 1600,
      url: "https://media.example.com/t/1600.webp",
    },
  ],
};

function imageAt(index: number, count = 3): ImageMedia {
  return {
    ...media,
    id: `test-image-${index}`,
    alt: `Frame ${index + 1} of ${count}`,
    sources: [
      {
        format: "webp",
        width: 1600,
        url: `https://media.example.com/t/${index}.webp`,
      },
    ],
  };
}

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

describe("MediaZoom in a study", () => {
  function setupGallery() {
    const frames = [0, 1, 2].map((index) => imageAt(index));

    return render(
      <MediaZoomProvider>
        {frames.map((frame) => (
          <MediaZoom key={frame.id} media={frame} alt={frame.alt}>
            <div className="media" />
          </MediaZoom>
        ))}
      </MediaZoomProvider>,
    );
  }

  function press(key: string) {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
    });

    act(() => {
      document.dispatchEvent(event);
    });

    return event;
  }

  function shownSource() {
    return document.querySelector("dialog img")?.getAttribute("src");
  }

  it("steps right in reading order and wraps at the end", () => {
    setupGallery();
    fireEvent.click(
      screen.getAllByRole("button", { name: /enlarge image/i })[0],
    );

    expect(shownSource()).toContain("/0.webp");

    expect(press("ArrowRight").defaultPrevented).toBe(true);
    expect(shownSource()).toContain("/1.webp");

    press("ArrowRight");
    expect(shownSource()).toContain("/2.webp");

    press("ArrowRight");
    expect(shownSource()).toContain("/0.webp");
  });

  it("steps left and wraps from the first item to the last", () => {
    setupGallery();
    fireEvent.click(
      screen.getAllByRole("button", { name: /enlarge image/i })[0],
    );

    press("ArrowLeft");
    expect(shownSource()).toContain("/2.webp");

    press("ArrowLeft");
    expect(shownSource()).toContain("/1.webp");
  });

  it("opens on the clicked figure, not the first", () => {
    setupGallery();
    fireEvent.click(
      screen.getAllByRole("button", { name: /enlarge image/i })[1],
    );

    expect(shownSource()).toContain("/1.webp");

    press("ArrowRight");
    expect(shownSource()).toContain("/2.webp");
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
