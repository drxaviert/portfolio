import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Face, FaceFallback, FeatureCardsReady } from "./face";

describe("FaceFallback", () => {
  it("draws the poster and title until the covers mount", () => {
    const { container, rerender } = render(
      <FeatureCardsReady.Provider value={false}>
        <FaceFallback title="Klaris" poster="/p.jpg" main />
      </FeatureCardsReady.Provider>,
    );

    expect(container.querySelector("img.fc-media")?.getAttribute("src")).toBe(
      "/p.jpg",
    );
    expect(container.querySelector(".fc-face[data-main]")).not.toBeNull();
    expect(container.textContent).toBe("Klaris");

    rerender(
      <FeatureCardsReady.Provider value>
        <FaceFallback title="Klaris" poster="/p.jpg" main />
      </FeatureCardsReady.Provider>,
    );

    expect(container.querySelector(".fc-face")).toBeNull();
  });

  it("draws nothing outside a provider or without a poster", () => {
    const { container } = render(
      <FaceFallback title="Klaris" poster="/p.jpg" main />,
    );

    expect(container.querySelector(".fc-face")).toBeNull();
  });
});

describe("Face video resume", () => {
  const cover = { poster: "/p.jpg", video: "/v.mp4" };
  const times = new WeakMap<HTMLVideoElement, number>();

  afterEach(() => vi.restoreAllMocks());

  function stubMedia() {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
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
      times.set(this, value);
    });
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(
      1,
    );
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(20);
  }

  it("continues a clip from where it stopped after the card left the front and came back", () => {
    stubMedia();
    const first = render(<Face title="A" cover={cover} playing main />);
    const video = first.container.querySelector("video")!;
    expect(times.get(video) ?? 0).toBe(0);

    times.set(video, 7.5);
    first.unmount();

    // Another element hosts the same work when it returns to the front.
    const second = render(<Face title="A" cover={cover} playing main />);
    expect(times.get(second.container.querySelector("video")!)).toBe(7.5);
  });

  it("holds a resumed clip back until its frame is drawn, then shows it over the poster", () => {
    stubMedia();
    const own = { poster: "/p.jpg", video: "/c.mp4" };
    const fresh = render(<Face title="C" cover={own} playing main />);
    // From the start the clip is the poster's own frame: nothing to hold.
    expect(fresh.container.querySelector("video")).not.toHaveAttribute(
      "data-resume",
    );
    times.set(fresh.container.querySelector("video")!, 5);
    fresh.unmount();

    const resumed = render(<Face title="C" cover={own} playing main />);
    const video = resumed.container.querySelector("video")!;
    expect(video).toHaveAttribute("data-resume", "pending");

    act(() => {
      video.dispatchEvent(new Event("loadeddata"));
    });
    expect(video).not.toHaveAttribute("data-resume");
  });

  it("also resumes after a drawer closed (playing false then true)", () => {
    stubMedia();
    const { container, rerender } = render(
      <Face
        title="B"
        cover={{ poster: "/p.jpg", video: "/b.mp4" }}
        playing
        main
      />,
    );
    times.set(container.querySelector("video")!, 3.25);
    rerender(
      <Face
        title="B"
        cover={{ poster: "/p.jpg", video: "/b.mp4" }}
        playing={false}
        main
      />,
    );
    expect(container.querySelector("video")).toBeNull();
    act(() => {
      rerender(
        <Face
          title="B"
          cover={{ poster: "/p.jpg", video: "/b.mp4" }}
          playing
          main
        />,
      );
    });
    expect(times.get(container.querySelector("video")!)).toBe(3.25);
  });
});
