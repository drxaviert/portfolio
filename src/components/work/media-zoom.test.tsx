import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ImageMedia, MediaManifest, VideoMedia } from "@/lib/media-types";
import { claimSound, lightboxOpen } from "@/components/media/audio-state";
// The live page gets this from the nav: it judges every press (pf-h2p.80).
import "@/components/overlay/press";
import { eventTime, pressOn } from "@/components/overlay/test-press";
import { MediaZoom, MediaZoomProvider } from "./media-zoom";

const css = readFileSync(
  join(process.cwd(), "src/components/work/media-zoom.css"),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of the first rule with exactly this selector. */
function ruleOf(selector: string): string {
  const at = css.indexOf(`\n${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf("}", at));
}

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

function clipAt(index: number): VideoMedia {
  return {
    id: `test-video-${index}`,
    kind: "video",
    width: 1920,
    height: 1080,
    alt: `Clip ${index + 1}`,
    caption: "Test",
    createdAt: "2026-12-02T00:00:00.000Z",
    original: "test.mp4",
    mp4: { url: `https://media.example.com/t/${index}.mp4`, bytes: 1 },
    poster: {
      avif: `https://media.example.com/t/${index}.avif`,
      jpg: `https://media.example.com/t/${index}.jpg`,
    },
    duration: 5,
    hasAudio: false,
    controls: true,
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

  it("keeps the thumbnail until the full-res picture has decoded", async () => {
    let release!: () => void;
    const decoded = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = HTMLImageElement.prototype.decode;

    Object.defineProperty(HTMLImageElement.prototype, "decode", {
      configurable: true,
      writable: true,
      value: vi.fn(() => decoded),
    });

    try {
      setup();
      const host = document.querySelector<HTMLElement>(".wd-zoom")!;
      const thumb = screen.getByTestId("thumb");

      fireEvent.click(screen.getByRole("button", { name: /enlarge image/i }));

      // The lightbox is mounted but the flight is held back: the thumbnail is
      // still there, so the open cannot start on the blurry placeholder.
      expect(host.getAttribute("data-flying")).toBeNull();
      expect(thumb).toBeVisible();
      expect(
        document.querySelector<HTMLElement>(".wd-lightbox-frame")!.style
          .visibility,
      ).toBe("hidden");
      // The scrim must not dim the page during that wait: it starts with the
      // flight, not with the dialog.
      expect(document.querySelector("dialog")!.dataset.status).toBe("initial");

      release();
      await vi.waitFor(() =>
        expect(host.getAttribute("data-flying")).toBe("true"),
      );
      expect(document.querySelector("dialog")!.dataset.status).toBe("open");
    } finally {
      if (original) {
        Object.defineProperty(HTMLImageElement.prototype, "decode", {
          configurable: true,
          writable: true,
          value: original,
        });
      } else {
        delete (HTMLImageElement.prototype as { decode?: unknown }).decode;
      }
    }
  });

  it("keeps a double-click's second click from dismissing what it opened", async () => {
    setup();
    const opener = screen.getByRole("button", { name: /enlarge image/i });

    // A plain click on the picture is the dismiss path; the test below only
    // means something while this one closes.
    fireEvent.click(opener);
    fireEvent.click(document.querySelector("dialog img")!, { detail: 1 });
    await vi.waitFor(() => expect(document.querySelector("dialog")).toBeNull());

    fireEvent.click(opener);
    // The second click of the gesture lands on the picture the first opened.
    fireEvent.click(document.querySelector("dialog img")!, { detail: 2 });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(document.querySelector("dialog")).not.toBeNull();
  });

  it("takes a double tap as one open, and one close (pf-h2p.80)", async () => {
    setup();
    const opener = screen.getByRole("button", { name: /enlarge image/i });
    const picture = () => document.querySelector("dialog img")!;
    const settle = () => act(() => new Promise((done) => setTimeout(done, 0)));
    const t = eventTime() + 5000;

    // A phone gives every tap `detail` 1, so the count cannot tell them apart.
    pressOn(opener, { at: t });
    pressOn(picture(), { at: t + 200 });
    await settle();
    expect(document.querySelector("dialog")).not.toBeNull();

    // The other way round the second tap lands on the thumbnail, and must not
    // open what the first has just closed.
    pressOn(picture(), { at: t + 2000 });
    await vi.waitFor(() => expect(document.querySelector("dialog")).toBeNull());
    pressOn(opener, { at: t + 2200 });
    await settle();
    expect(document.querySelector("dialog")).toBeNull();

    pressOn(opener, { at: t + 4000 });
    expect(document.querySelector("dialog")).not.toBeNull();
  });
});

describe("MediaZoom closing during the opening flight", () => {
  function box(width: number, height: number, left = 0, top = 0) {
    return {
      x: left,
      y: top,
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      toJSON: () => ({}),
    } as DOMRect;
  }

  it("flies back to the fitted rect, not the halfway picture's box", async () => {
    const frames: Keyframe[][] = [];
    let opening = true;
    const originalAnimate = Element.prototype.animate;

    // jsdom's animate is a stub that only finishes; this one also takes the
    // opening transform off the frame when it is cancelled, as the browser does.
    Object.defineProperty(Element.prototype, "animate", {
      configurable: true,
      writable: true,
      value: vi.fn((keyframes: Keyframe[]) => {
        frames.push(keyframes);
        return {
          cancel: () => {
            opening = false;
          },
          finished: Promise.resolve(),
          playState: "running",
        };
      }),
    });

    try {
      setup();
      screen.getByTestId("thumb").getBoundingClientRect = () =>
        box(100, 100, 10, 20);

      fireEvent.click(screen.getByRole("button", { name: /enlarge image/i }));

      // Halfway through the open, the frame is still transformed: its box reads
      // 200 wide. Cancelling the flight restores the fitted 400.
      document.querySelector<HTMLElement>(
        ".wd-lightbox-frame",
      )!.getBoundingClientRect = () =>
        opening ? box(200, 200) : box(400, 400);

      // The open waits for the full-res decode, so the flight starts a tick
      // after the click.
      await vi.waitFor(() => expect(frames).toHaveLength(1));

      fireEvent.click(screen.getByRole("button", { name: "Close" }));

      expect(opening).toBe(false);
      expect(frames).toHaveLength(2);
      expect(frames[1].at(-1)?.transform).toBe(
        "translate(10px, 20px) scale(0.25, 0.25)",
      );
    } finally {
      Element.prototype.animate = originalAnimate;
    }
  });
});

describe("MediaZoom from a drifting thumbnail", () => {
  it("starts and ends on the picture as the thumbnail crops it", async () => {
    const calls: { target: Element; frames: Keyframe[] }[] = [];
    const originalAnimate = Element.prototype.animate;
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height }) as DOMRect;

    Object.defineProperty(Element.prototype, "animate", {
      configurable: true,
      writable: true,
      value: function (this: Element, frames: Keyframe[]) {
        calls.push({ target: this, frames });
        return { cancel() {}, finished: Promise.resolve() };
      },
    });

    try {
      render(
        <MediaZoom media={media} alt={media.alt}>
          <div className="media" data-testid="thumb">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="media-asset" data-testid="asset" alt="" />
          </div>
        </MediaZoom>,
      );
      // A 160 x 90 frame; its layer is 10% taller and sits 7px above it.
      screen.getByTestId("thumb").getBoundingClientRect = () =>
        rect(0, 0, 160, 90);
      screen.getByTestId("asset").getBoundingClientRect = () =>
        rect(0, -7.2, 160, 99);

      fireEvent.click(screen.getByRole("button", { name: /enlarge image/i }));
      await vi.waitFor(() => expect(calls).toHaveLength(2));

      const pose = "translate(-5%, -8%) scale(1.1, 1.1)";
      expect(calls[1].target).toHaveClass("media-asset");
      expect(calls[1].frames).toEqual([
        { transform: pose },
        { transform: "none" },
      ]);

      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(calls).toHaveLength(4);
      expect(calls[3].target).toHaveClass("media-asset");
      expect(calls[3].frames.at(-1)).toEqual({ transform: pose });
    } finally {
      Element.prototype.animate = originalAnimate;
    }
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

  it("steps in reading order across masonry columns, not column by column", () => {
    // distribute(Array(9).fill(1), 3): the DOM runs column by column, but the
    // source order is the index each cell carries.
    const columns = [
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
    ];

    render(
      <MediaZoomProvider>
        <div className="wd-fig-row" data-masonry="">
          {columns.map((stack, column) => (
            <div className="wd-masonry-col" key={column}>
              {stack.map((index) => {
                const frame = imageAt(index, 9);

                return (
                  <div data-masonry-index={index} key={index}>
                    <MediaZoom media={frame} alt={frame.alt}>
                      <div className="media" />
                    </MediaZoom>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </MediaZoomProvider>,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: /enlarge image/i })[0],
    );

    const order = [shownSource()];

    for (let i = 1; i < 9; i += 1) {
      press("ArrowRight");
      order.push(shownSource());
    }

    expect(order).toEqual(
      Array.from({ length: 9 }, (_, index) =>
        expect.stringContaining(`/${index}.webp`),
      ),
    );

    // And round the end: 8 -> 0.
    press("ArrowRight");
    expect(shownSource()).toContain("/0.webp");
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

  it("draws a dot for each piece, and none for a study with one", () => {
    const { unmount } = setupGallery();
    fireEvent.click(
      screen.getAllByRole("button", { name: /enlarge image/i })[0],
    );
    expect(document.querySelectorAll("dialog .position-dot")).toHaveLength(3);
    unmount();

    setup();
    fireEvent.click(screen.getByRole("button", { name: /enlarge image/i }));
    expect(document.querySelector("dialog")).not.toBeNull();
    expect(document.querySelector("dialog .position-dots")).toBeNull();
  });

  it("steps from the dots, wraps, and never closes on them", () => {
    setupGallery();
    fireEvent.click(
      screen.getAllByRole("button", { name: /enlarge image/i })[0],
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(shownSource()).toContain("/1.webp");

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(shownSource()).toContain("/2.webp");

    fireEvent.click(document.querySelector("dialog .position-dots")!);
    expect(document.querySelector("dialog")!.dataset.status).not.toBe("close");
    expect(shownSource()).toContain("/2.webp");
  });

  it("takes back a press on a control that is let go beside it", () => {
    setupGallery();
    fireEvent.click(
      screen.getAllByRole("button", { name: /enlarge image/i })[0],
    );
    const dialog = document.querySelector("dialog")!;

    // The browser sends such a click to what holds both ends: the dialog.
    fireEvent.pointerDown(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(dialog, { detail: 1 });
    expect(dialog.dataset.status).not.toBe("close");
    expect(shownSource()).toContain("/0.webp");

    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog, { detail: 1 });
    expect(dialog.dataset.status).toBe("close");
  });

  it("does not step on the second half of the double-click that opened it", () => {
    setupGallery();
    fireEvent.click(
      screen.getAllByRole("button", { name: /enlarge image/i })[0],
      { detail: 1 },
    );
    const next = screen.getByRole("button", { name: "Next" });

    fireEvent.click(next, { detail: 2 });
    expect(shownSource()).toContain("/0.webp");

    // Quick clicks that start on the dots all count.
    fireEvent.click(next, { detail: 1 });
    fireEvent.click(next, { detail: 2 });
    expect(shownSource()).toContain("/2.webp");
  });

  it("takes every quick tap on the dots, once it is open (pf-h2p.80)", () => {
    setupGallery();
    const t = eventTime() + 60_000;
    pressOn(screen.getAllByRole("button", { name: /enlarge image/i })[0], {
      at: t,
    });
    const next = screen.getByRole("button", { name: "Next" });

    for (let tap = 0; tap < 4; tap += 1)
      pressOn(next, { at: t + 200 + tap * 90, x: 300, y: 800 });

    // Four steps round three pieces.
    expect(shownSource()).toContain("/1.webp");
  });

  it("does not step a picture that is on its way home", () => {
    setupGallery();
    fireEvent.click(
      screen.getAllByRole("button", { name: /enlarge image/i })[0],
    );
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    press("ArrowRight");

    expect(shownSource()).toContain("/0.webp");
  });

  it("closes after a step and returns focus to the opener", async () => {
    setupGallery();
    const opener = screen.getAllByRole("button", {
      name: /enlarge image/i,
    })[0];

    fireEvent.click(opener);
    press("ArrowRight");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    await vi.waitFor(() => expect(document.querySelector("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
  });
});

describe("MediaZoom by touch", () => {
  const WIDTH = 400;
  let restoreDecode: () => void;

  beforeEach(() => {
    vi.stubGlobal("innerWidth", WIDTH);
    const proto = HTMLImageElement.prototype;
    const original = Object.getOwnPropertyDescriptor(proto, "decode");
    Object.defineProperty(proto, "decode", {
      configurable: true,
      value: () => Promise.resolve(),
    });
    restoreDecode = () => {
      if (original) Object.defineProperty(proto, "decode", original);
      else delete (proto as { decode?: unknown }).decode;
    };
  });

  afterEach(() => {
    restoreDecode();
    vi.unstubAllGlobals();
  });

  function touch(type: string, x: number, y: number, at: number) {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
    });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      pointerType: { value: "touch" },
      isPrimary: { value: true },
      timeStamp: { value: at },
    });
    return event;
  }

  /** A flick from `from` to `to`, landing on `on`. */
  function flick(from: number, to: number, on = "[data-current] img") {
    act(() => {
      document
        .querySelector(`dialog ${on}`)!
        .dispatchEvent(touch("pointerdown", from, 300, 0));
      for (let i = 1; i <= 6; i += 1) {
        const x = from + ((to - from) * i) / 6;
        window.dispatchEvent(touch("pointermove", x, 300, i * 16));
      }
      window.dispatchEvent(touch("pointerup", to, 300, 100));
    });
  }

  const position = () =>
    document.querySelector("dialog [aria-live]")?.textContent?.slice(0, 6);
  const mounted = () =>
    document.querySelectorAll("dialog .wd-lightbox-page").length;

  async function openGallery(
    at: number,
    item: (index: number) => MediaManifest = (index) => imageAt(index),
    count = 3,
  ) {
    render(
      <MediaZoomProvider>
        {Array.from({ length: count }, (_, index) => (
          <MediaZoom
            key={index}
            media={item(index)}
            alt={`Frame ${index + 1} of ${count}`}
          >
            <div className="media" />
          </MediaZoom>
        ))}
      </MediaZoomProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: /enlarge/i })[at]);
    await vi.waitFor(() =>
      expect(document.querySelector("dialog")!.dataset.status).toBe("open"),
    );
    await act(async () => {});
  }

  it("steps on a swipe, and mounts the pieces beside it only for a finger", async () => {
    await openGallery(1);
    expect(mounted()).toBe(1);

    flick(300, 100);
    expect(position()).toBe("3 of 3");
    expect(mounted()).toBeGreaterThan(1);
    expect(
      document.querySelectorAll("dialog .wd-lightbox-page:not([inert])"),
    ).toHaveLength(1);

    flick(100, 300);
    expect(position()).toBe("2 of 3");
  });

  it("goes round both ends, as the keys do", async () => {
    await openGallery(2);

    flick(300, 100);
    expect(position()).toBe("1 of 3");

    flick(100, 300);
    expect(position()).toBe("3 of 3");

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight" }),
      );
    });
    expect(position()).toBe("1 of 3");
  });

  it("travels one screen from the last piece to the first, not the whole set", async () => {
    await openGallery(2);
    const strip = document.querySelector<HTMLElement>(".wd-lightbox-strip")!;
    const place = () =>
      document.querySelector<HTMLElement>("dialog [data-current]")!.style
        .transform;
    expect(place()).toBe("translateX(calc(32px + 200vw))");

    flick(300, 100);
    expect(position()).toBe("1 of 3");
    expect(place()).toBe("translateX(calc(48px + 300vw))");
    // Under way to it: the strip is drawn between the two.
    expect(strip.style.transform).toMatch(/- 300vw/);
  });

  it("stands the other of two pieces on both sides", async () => {
    await openGallery(0, (index) => imageAt(index, 2), 2);
    act(() => {
      document
        .querySelector("dialog [data-current] img")!
        .dispatchEvent(touch("pointerdown", 200, 300, 0));
    });
    const sources = [
      ...document.querySelectorAll("dialog .wd-lightbox-page"),
    ].map((page) => page.querySelector("img")!.getAttribute("src"));
    expect(sources).toEqual([
      expect.stringContaining("/1.webp"),
      expect.stringContaining("/0.webp"),
      expect.stringContaining("/1.webp"),
    ]);

    flick(100, 300);
    expect(position()).toBe("2 of 2");
    flick(100, 300);
    expect(position()).toBe("1 of 2");
    flick(300, 100);
    expect(position()).toBe("2 of 2");
  });

  it("has nowhere to go in a study of one", async () => {
    await openGallery(0, (index) => imageAt(index, 1), 1);
    const strip = document.querySelector<HTMLElement>(".wd-lightbox-strip")!;
    const rest = strip.style.transform;

    flick(300, 100);
    expect(mounted()).toBe(1);
    expect(strip.style.transform).toBe(rest);
    expect(document.querySelector("dialog")!.dataset.status).toBe("open");
  });

  it("does not close on the click a drag can end with, only on a tap", async () => {
    await openGallery(0);
    const dialog = document.querySelector("dialog")!;

    flick(300, 100);
    fireEvent.click(dialog.querySelector("[data-current] img")!);
    expect(dialog.dataset.status).toBe("open");

    fireEvent.click(dialog.querySelector("[data-current] img")!);
    expect(dialog.dataset.status).toBe("close");
  });

  it("goes along with a swipe on its way when a key steps, without a jump", async () => {
    await openGallery(0);
    const strip = document.querySelector<HTMLElement>(".wd-lightbox-strip")!;
    /** What is left to travel to the current piece, in px. */
    const left = () => {
      const [, px, screens] = strip.style.transform.match(
        /calc\((-?[\d.]+)px - (\d+)vw\)/,
      )!;
      return Number(px) + (Number(screens) / 100) * 16;
    };

    flick(300, 100);
    // Some of the way there: the spring has a frame of its own to draw yet.
    await act(() => new Promise((resolve) => setTimeout(resolve, 60)));
    const before = left();
    expect(before).toBeGreaterThan(8);

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight" }),
      );
    });
    expect(position()).toBe("3 of 3");
    // One screen more to go from where it was drawn, and no change in place.
    const screen = WIDTH + 16;
    expect(left()).toBeGreaterThan(before + screen * 0.8);
    expect(left()).toBeLessThanOrEqual(before + screen + 1);
    expect(document.querySelector("dialog [data-turn]")).toBeNull();
  });

  it("leaves the X alone through a swipe, on a layer of its own", async () => {
    await openGallery(1);
    const close = screen.getByRole("button", { name: "Close" });
    const changes: MutationRecord[] = [];
    const watch = new MutationObserver((list) => changes.push(...list));
    watch.observe(close, { attributes: true, childList: true, subtree: true });

    flick(300, 100);
    flick(300, 100);
    await act(async () => {});
    changes.push(...watch.takeRecords());
    watch.disconnect();

    expect(screen.getByRole("button", { name: "Close" })).toBe(close);
    expect(document.querySelector("dialog")!.dataset.status).toBe("open");
    expect(changes).toEqual([]);
    // Without it Chrome moves the button from one shared layer to another as the
    // pictures pass, and a phone shows the new one before it is drawn.
    expect(ruleOf(".wd-lightbox-close")).toMatch(/will-change: transform;/);
  });

  it("leaves a finger on the transport bar to the bar", async () => {
    await openGallery(0, clipAt);

    flick(300, 100, ".video-controls");
    expect(position()).toBe("1 of 3");
  });

  it("keeps a clip beside the current one to its poster", async () => {
    await openGallery(0, clipAt);

    // A press is enough to bring the neighbours in.
    act(() => {
      document
        .querySelector("dialog [data-current] video")!
        .dispatchEvent(touch("pointerdown", 200, 300, 0));
    });

    expect(mounted()).toBe(3);
    expect(document.querySelectorAll("dialog video")).toHaveLength(1);
    expect(
      document.querySelectorAll("dialog .wd-lightbox-poster"),
    ).toHaveLength(2);
  });
});

describe("MediaZoom, a step in place", () => {
  let decodes: { src: string; resolve: () => void }[];
  let restore: () => void;

  beforeEach(() => {
    decodes = [];
    const proto = HTMLImageElement.prototype;
    const original = Object.getOwnPropertyDescriptor(proto, "decode");
    Object.defineProperty(proto, "decode", {
      configurable: true,
      value(this: HTMLImageElement) {
        return new Promise<void>((resolve) =>
          decodes.push({ src: this.getAttribute("src")!, resolve }),
        );
      },
    });
    restore = () => {
      if (original) Object.defineProperty(proto, "decode", original);
      else delete (proto as { decode?: unknown }).decode;
    };
  });
  afterEach(() => restore());

  const pages = () =>
    [...document.querySelectorAll<HTMLElement>(".wd-lightbox-page")].map(
      (page) => ({
        page,
        role: page.dataset.turn,
        current: page.dataset.current !== undefined,
        src: page.querySelector("img")?.getAttribute("src")?.match(/\d+/)?.[0],
      }),
    );
  const roles = () => pages().map(({ src, role }) => [src, role]);
  const press = (key = "ArrowRight") =>
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key }));
    });
  /** Lets the piece's picture be drawn. */
  const decoded = (src: string) =>
    act(async () => {
      for (const each of decodes) if (each.src.includes(src)) each.resolve();
    });

  async function openStudy(
    item: (index: number) => MediaManifest = (index) => imageAt(index),
  ) {
    render(
      <MediaZoomProvider>
        {[0, 1, 2].map((index) => (
          <MediaZoom key={index} media={item(index)} alt={`Piece ${index + 1}`}>
            <div className="media" />
          </MediaZoom>
        ))}
      </MediaZoomProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: /enlarge/i })[0]);
    await decoded("/0");
    const dialog = document.querySelector("dialog")!;
    await vi.waitFor(() => expect(dialog.dataset.status).toBe("open"));
    return dialog;
  }

  it("holds the old picture until the new one is decoded, then drops it", async () => {
    const dialog = await openStudy();
    const [{ page: old }] = pages();

    press();
    // The dots and the live region answer the key at once.
    expect(dialog.querySelector("[aria-live]")).toHaveTextContent("2 of 3");
    expect(roles()).toEqual([
      ["0", "hold"],
      ["1", "wait"],
    ]);
    // The same frame, so its picture never blinks; in the new one's place.
    expect(pages()[0].page).toBe(old);
    expect(old.style.transform).toBe(pages()[1].page.style.transform);
    expect(old).toHaveAttribute("inert");

    await decoded("/1");
    // jsdom runs no transitions: the change is over as soon as it starts.
    expect(roles()).toEqual([["1", undefined]]);
  });

  it("does not wait for a slow picture past the cap", async () => {
    await openStudy();
    press();
    await vi.waitFor(() => expect(roles()).toEqual([["1", undefined]]));
  });

  it("follows a run of keys to the last piece asked for, two frames at most", async () => {
    await openStudy();
    press();
    press();
    expect(pages()).toHaveLength(2);
    press();
    press();
    expect(pages()).toHaveLength(2);
    expect(pages().find(({ current }) => current)?.src).toBe("1");

    await decoded("/1");
    expect(roles()).toEqual([["1", undefined]]);
  });

  it("shows a clip's poster on the way, and stops the clip that leaves", async () => {
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, "pause")
      .mockImplementation(() => {});
    await openStudy(clipAt);
    const [{ page: old }] = pages();
    const leaving = old.querySelector("video")!;
    pause.mockClear();

    press();
    expect(pause.mock.contexts).toContain(leaving);
    const { page } = pages().find(({ current }) => current)!;
    expect(page.querySelector(".wd-lightbox-poster")).not.toBeNull();
    expect(page.querySelector("video")!.autoplay).toBe(false);

    await decoded("/1.jpg");
    expect(roles()).toEqual([["1", undefined]]);
    expect(page.querySelector("video")!.autoplay).toBe(true);
    pause.mockRestore();
  });

  it("keeps the page's clips quiet from the first clip with sound to the close", async () => {
    const inline = document.createElement("video");
    const pause = vi.spyOn(inline, "pause").mockImplementation(() => {});
    const release = claimSound(inline);
    // A picture, a clip with sound, a picture.
    await openStudy((index) =>
      index === 1 ? { ...clipAt(1), hasAudio: true } : imageAt(index),
    );
    expect(lightboxOpen()).toBe(false);

    press();
    expect(lightboxOpen()).toBe(true);
    expect(pause).toHaveBeenCalled();
    await decoded("/1.jpg");

    press();
    await decoded("/2");
    // The clip has gone, the lightbox has not.
    expect(document.querySelector("dialog video")).toBeNull();
    expect(lightboxOpen()).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await vi.waitFor(() => expect(document.querySelector("dialog")).toBeNull());
    expect(lightboxOpen()).toBe(false);
    release();
  });

  it("closes on the picture that is still on screen", async () => {
    const dialog = await openStudy();
    press();
    // The stylesheet's start pose: the new piece is not drawn yet.
    pages().find(({ current }) => current)!.page.style.opacity = "0";
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(dialog.dataset.status).toBe("close");
    expect(roles()).toEqual([["0", undefined]]);
    expect(pages()[0].current).toBe(true);
  });

  it("has its timing in the stylesheet, and a short crossfade if reduced", () => {
    const box = ruleOf(".wd-lightbox");
    expect(box).toContain("--zoom-step: var(--duration-medium-5);");
    expect(box).toContain("--zoom-step-ease: var(--ease-default);");
    expect(box).toContain("--zoom-step-fade: var(--duration-short-6);");
    const reduced = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(reduced).toMatch(/--zoom-step: var\(--duration-short-4\);/);
    // The frame does the moving: no piece slides past another.
    expect(css).not.toMatch(/translate: calc|--zoom-by/);
  });

  it("lands on a resize, with the old piece gone in the same go", async () => {
    const waiting: (() => void)[] = [];
    const animate = vi.spyOn(Element.prototype, "animate").mockImplementation(
      () =>
        ({
          cancel() {},
          effect: { getComputedTiming: () => ({ progress: 0.5 }) },
          finished: new Promise<void>((resolve) => waiting.push(resolve)),
        }) as unknown as Animation,
    );
    await openStudy();
    press();
    await decoded("/1");
    expect(roles()).toEqual([
      ["0", "out"],
      ["1", "in"],
    ]);

    // Not in act(): nothing may be left for a later commit.
    window.dispatchEvent(new Event("resize"));
    expect(roles()).toEqual([["1", undefined]]);
    animate.mockRestore();
  });

  it("takes the transport bar out of the change", () => {
    const rule = ruleOf(
      ".wd-lightbox .wd-lightbox-page[data-turn] .video-controls",
    );
    expect(rule).toMatch(/opacity: 0;/);
    expect(rule).toMatch(/pointer-events: none;/);
  });
});

describe("MediaZoom focus", () => {
  function openStudy(count: number, item: (index: number) => MediaManifest) {
    render(
      <MediaZoomProvider>
        {Array.from({ length: count }, (_, index) => (
          <MediaZoom key={index} media={item(index)} alt={`Piece ${index + 1}`}>
            <div className="media" />
          </MediaZoom>
        ))}
      </MediaZoomProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: /enlarge/i })[0]);
    return document.querySelector("dialog")!;
  }
  const arrow = (key = "ArrowRight") =>
    act(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
    });

  it("rests on the named dialog, not on Close, and stays there on a step", () => {
    const dialog = openStudy(3, (index) => imageAt(index));
    expect(document.activeElement).toBe(dialog);
    expect(dialog).toHaveAccessibleName("Media viewer");
    // Close is a Tab away; the dialog itself is no Tab stop.
    expect(dialog.tabIndex).toBe(-1);
    expect(screen.getByRole("button", { name: "Close" }).tabIndex).toBe(0);

    arrow();
    expect(document.activeElement).toBe(dialog);
    // The name is what holds the focus: it must not change under it.
    expect(dialog).toHaveAccessibleName("Media viewer");
  });

  it("leaves Close when the arrow keys step from it", () => {
    const dialog = openStudy(3, (index) => imageAt(index));
    screen.getByRole("button", { name: "Close" }).focus();

    arrow("ArrowLeft");
    expect(document.activeElement).toBe(dialog);
  });

  it("keeps the focus on Close where the arrow keys do nothing", () => {
    const dialog = openStudy(1, (index) => imageAt(index));
    expect(document.activeElement).toBe(dialog);
    expect(dialog).toHaveAccessibleName("Piece 1");

    const close = screen.getByRole("button", { name: "Close" });
    close.focus();
    arrow();
    expect(document.activeElement).toBe(close);
  });

  it("takes the focus back from a piece that has left", () => {
    const dialog = openStudy(3, clipAt);
    dialog
      .querySelector<HTMLElement>(".video-controls button")!
      .focus({ preventScroll: true });
    expect(document.activeElement).not.toBe(dialog);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(document.activeElement).toBe(dialog);
  });

  it("says where the reader is once the picture has landed, then on each step", async () => {
    const dialog = openStudy(3, (index) => imageAt(index));
    const live = dialog.querySelector("[aria-live]")!;
    // There before it speaks, or nothing is announced.
    expect(live).toBeEmptyDOMElement();

    await vi.waitFor(() => expect(live).toHaveTextContent("1 of 3: Piece 1"));
    arrow();
    expect(live).toHaveTextContent("2 of 3: Piece 2");
  });
});

describe("the place of the dots", () => {
  it("is the middle of a band at the foot of the screen, for every piece", () => {
    const row = ruleOf(".wd-lightbox-dots").replace(/\s+/g, " ");
    expect(row).toContain(
      "margin-bottom: round( (var(--zoom-band) + var(--safe-bottom) - var(--position-dots-h)) / 2, 1px );",
    );
    // The band is the screen's, and the picture is fitted above it.
    const band = ruleOf(".wd-lightbox[data-dots]");
    for (const rule of [row, band]) {
      expect(rule).not.toMatch(/--zoom-[wh]\b|--zoom-fit/);
    }
    expect(ruleOf(".wd-lightbox")).toContain(
      "--zoom-max-h: calc(100dvh - var(--zoom-gap) - var(--zoom-band));",
    );
  });

  it("is not told the piece's shape, and nothing moves the row on a step", () => {
    const animate = vi.spyOn(Element.prototype, "animate");
    render(
      <MediaZoomProvider>
        {[
          [1600, 900],
          [900, 1600],
        ].map(([width, height], index) => (
          <MediaZoom
            key={index}
            media={{ ...imageAt(index, 2), width, height }}
            alt={`Piece ${index + 1}`}
          >
            <div className="media" />
          </MediaZoom>
        ))}
      </MediaZoomProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: /enlarge/i })[0]);
    const dialog = document.querySelector("dialog")!;
    const row = dialog.querySelector<HTMLElement>(".wd-lightbox-dots")!;
    const style = row.getAttribute("style");

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(dialog.querySelector("[aria-live]")).toHaveTextContent("2 of 2");
    expect(dialog.getAttribute("style")).toBeNull();
    expect(row.getAttribute("style")).toBe(style);
    expect(animate.mock.contexts).not.toContain(row);
    animate.mockRestore();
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
