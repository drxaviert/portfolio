import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CanvasItem } from "./infinite-canvas";
import type { VideoMedia } from "@/lib/media-types";
import { FocusViewer } from "./focus-viewer";

vi.mock("@/components/media/media-video", () => ({
  MediaVideo: () => <video data-testid="viewer-video" />,
}));

vi.mock("@/components/media/media-image", () => ({
  MediaImage: () => <div data-testid="viewer-image" />,
}));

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
  poster: {
    avif: "https://media.example.com/test/poster.avif",
    jpg: "https://media.example.com/test/poster.jpg",
  },
  duration: 30,
  hasAudio: false,
};

const item: CanvasItem = { key: "test-0", project: "Test", media };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("FocusViewer open wait", () => {
  it("does not call onReady after an unmount during the 8s wait", async () => {
    const onReady = vi.fn();
    const onClosed = vi.fn();

    const { unmount } = render(
      <FocusViewer
        items={[item]}
        initialIndex={0}
        onReady={onReady}
        onClosed={onClosed}
      />,
    );

    unmount();
    await act(async () => {
      await Promise.resolve();
    });
    vi.advanceTimersByTime(8100);

    expect(onReady).not.toHaveBeenCalled();
    expect(onClosed).not.toHaveBeenCalled();
  });

  it("renders chrome only for a canvas-owned open and closes through the canvas", () => {
    const onClosing = vi.fn(() => ({
      rect: null,
      prepared: Promise.resolve(),
    }));
    const onClosed = vi.fn();

    const { container } = render(
      <FocusViewer
        items={[item]}
        initialIndex={0}
        canvasOwned
        onClosing={onClosing}
        onClosed={onClosed}
      />,
    );

    expect(container.querySelector(".cv-viewer")).toHaveAttribute(
      "data-canvas-owned",
    );
    expect(container.querySelector(".cv-viewer__media")).toBeNull();

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClosing).toHaveBeenCalledWith(0, undefined, true);

    act(() => {
      vi.advanceTimersByTime(1600);
    });

    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("closes a pending canvas-owned glide through the canvas", () => {
    const onClosing = vi.fn(() => ({
      rect: null,
      prepared: Promise.resolve(),
    }));
    const onClosed = vi.fn();

    render(
      <FocusViewer
        items={[item]}
        initialIndex={0}
        canvasOwned
        pending
        onClosing={onClosing}
        onClosed={onClosed}
      />,
    );

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClosing).toHaveBeenCalledWith(0, undefined, true);

    act(() => {
      vi.advanceTimersByTime(1600);
    });

    expect(onClosed).toHaveBeenCalledTimes(1);
  });
});

describe("FocusViewer caption placement", () => {
  it("leaves the caption free of inline geometry, so CSS owns its centre", () => {
    const { container } = render(
      <FocusViewer
        items={[item]}
        initialIndex={0}
        canvasOwned
        onClosed={() => undefined}
      />,
    );
    const caption = container.querySelector(
      ".cv-viewer__caption",
    ) as HTMLElement | null;

    expect(caption?.style.top).toBe("");
    expect(caption?.style.left).toBe("");
    expect(caption?.style.bottom).toBe("");
    expect(caption?.style.transform).toBe("");
  });
});

describe("FocusViewer Arrow step", () => {
  const items: CanvasItem[] = [0, 1, 2].map((i) => ({
    key: `test-${i}`,
    project: `Test ${i}`,
    media: { ...media, id: `clip-${i}` },
  }));

  function setup(index = 0) {
    const calls: string[] = [];
    const { container } = render(
      <FocusViewer
        items={items}
        initialIndex={index}
        canvasOwned
        takeStill={() => {
          calls.push("still");
          return { element: document.createElement("canvas") };
        }}
        onStep={() => calls.push("release")}
        onClosing={() => ({ rect: null, prepared: Promise.resolve() })}
        onClosed={vi.fn()}
      />,
    );
    const root = container.querySelector(".cv-viewer")!;
    const roles = () =>
      [...root.querySelectorAll("[data-switch-page]")].map((page) => [
        page.querySelector(".cv-viewer__slide")?.getAttribute("data-media-id"),
        page.getAttribute("data-turn"),
      ]);
    const pass = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    return { root, roles, calls, pass };
  }

  it("steps through the shared switch: the plane's last frame gives way", async () => {
    const { root, roles, calls, pass } = setup();
    expect(root).toHaveAttribute("data-lightbox-switch");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    // The still is taken before the plane goes, and stands in the old piece.
    expect(calls).toEqual(["still", "release"]);
    expect(root).not.toHaveAttribute("data-canvas-owned");
    expect(roles()).toEqual([
      ["clip-0", "hold"],
      ["clip-1", "wait"],
    ]);
    expect(
      root.querySelector('[data-turn="hold"] .cv-viewer__still canvas'),
    ).not.toBeNull();
    // The new clip is its poster until the step is over.
    expect(root.querySelector("video")).toBeNull();
    expect(root).toHaveAttribute("aria-label", "Test");

    await pass(300);
    expect(roles()).toEqual([["clip-1", null]]);
    expect(root.querySelector("video")).not.toBeNull();
  });

  it("goes round both ends, one step for a held key", async () => {
    const { root, roles, pass } = setup(2);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight", repeat: true });
    await pass(300);
    expect(roles()).toEqual([["clip-0", null]]);
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    await pass(300);
    expect(roles()).toEqual([["clip-2", null]]);
    expect(root.querySelectorAll(".cv-viewer__frame")).toHaveLength(1);
  });

  it("has two pieces at most, however fast the keys come", () => {
    const { root, roles } = setup();
    for (let i = 0; i < 4; i++)
      fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(roles()).toEqual([
      ["clip-0", "hold"],
      ["clip-1", "wait"],
    ]);
    expect(root.querySelector(".cv-viewer__chip")).toHaveTextContent("Test 1");
  });

  it("closes on the picture that is still on screen", () => {
    const { root, roles } = setup();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    (root.querySelector("[data-top]") as HTMLElement).style.opacity = "0";
    fireEvent.keyDown(window, { key: "Escape" });
    expect(roles()).toEqual([["clip-0", null]]);
  });
});

describe("FocusViewer close focus", () => {
  it("moves focus out of the overlay before it is hidden", () => {
    const onClosing = vi.fn(() => ({
      rect: null,
      prepared: Promise.resolve(),
    }));
    let focusInOverlay: boolean | null = null;
    const onClosed = vi.fn(() => {
      const overlay = document.querySelector(".cv-viewer");
      focusInOverlay = !!overlay?.contains(document.activeElement);
    });

    const { container } = render(
      <FocusViewer
        items={[item]}
        initialIndex={0}
        canvasOwned
        onClosing={onClosing}
        onClosed={onClosed}
      />,
    );

    const button =
      container.querySelector<HTMLButtonElement>(".cv-viewer__close");
    expect(button).not.toBeNull();
    button!.focus();
    expect(document.activeElement).toBe(button);

    fireEvent.click(button!);
    act(() => {
      vi.advanceTimersByTime(1600);
    });

    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(focusInOverlay).toBe(false);
  });
});

describe("FocusViewer project chip", () => {
  const niod: CanvasItem = { ...item, project: "NIOD" };

  function chipOf(onProject?: (go: () => void) => void) {
    const { container } = render(
      <FocusViewer
        items={[niod]}
        initialIndex={0}
        canvasOwned
        onProject={onProject}
        onClosed={vi.fn()}
      />,
    );

    return container.querySelector<HTMLAnchorElement>(".cv-viewer__chip")!;
  }

  it("holds a plain click until the exit has played, then follows the link", () => {
    const onProject = vi.fn();
    const chip = chipOf(onProject);
    const clicks: boolean[] = [];
    const record = (event: MouseEvent) => {
      clicks.push(event.defaultPrevented);
      event.preventDefault();
    };
    document.addEventListener("click", record);

    try {
      fireEvent.click(chip);
      expect(onProject).toHaveBeenCalledTimes(1);

      // The exit ends: `go` re-clicks the link, un-prevented this time.
      onProject.mock.calls[0][0]();
      expect(onProject).toHaveBeenCalledTimes(1);
      expect(clicks).toEqual([true, false]);
    } finally {
      document.removeEventListener("click", record);
    }
  });

  it("leaves modified clicks to the browser", () => {
    const onProject = vi.fn();
    const chip = chipOf(onProject);

    fireEvent.click(chip, { metaKey: true });
    fireEvent.click(chip, { ctrlKey: true });

    expect(onProject).not.toHaveBeenCalled();
  });

  it("skips the exit under reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    const onProject = vi.fn();
    const chip = chipOf(onProject);

    fireEvent.click(chip);

    expect(onProject).not.toHaveBeenCalled();
  });
});

describe("FocusViewer swipe", () => {
  const items: CanvasItem[] = ["Google", "NIOD", "Klaris", "Linksys"].map(
    (project, i) => ({
      key: `k-${i}`,
      project,
      media: { ...media, id: `clip-${i}`, caption: project },
    }),
  );

  /** One finger, with real timestamps: velocity is read from the events. */
  function touch(target: Element) {
    let t = 1000;
    const send = (type: string, x: number, y: number, after: number) => {
      t += after;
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
        timeStamp: { value: t },
      });
      act(() => {
        target.dispatchEvent(event);
      });
    };
    return {
      down: (x: number, y = 400) => send("pointerdown", x, y, 0),
      move: (x: number, y = 400, after = 16) =>
        send("pointermove", x, y, after),
      up: (x: number, y = 400, after = 8) => send("pointerup", x, y, after),
    };
  }

  function open(index = 1) {
    const props = { onStep: vi.fn(), takeStill: vi.fn(() => null) };
    const { container } = render(
      <FocusViewer
        items={items}
        initialIndex={index}
        canvasOwned
        onClosed={vi.fn()}
        {...props}
      />,
    );
    const root = container.querySelector(".cv-viewer")!;
    const shown = () =>
      [...root.querySelectorAll(".cv-viewer__slide")].map((slide) =>
        slide.getAttribute("data-media-id"),
      );
    return { root, shown, ...props };
  }

  it("mounts no neighbour until a finger touches the viewer", () => {
    const { root, shown } = open();
    expect(root.querySelectorAll(".cv-viewer__frame")).toHaveLength(1);

    const finger = touch(root.querySelector(".cv-viewer__backdrop")!);
    finger.down(700);
    finger.up(700);

    expect(shown()).toEqual(["clip-0", "clip-2"]);
    expect(root.querySelectorAll("video")).toHaveLength(0);
  });

  it("commits a flick: name, caption and announcement follow at once", () => {
    const { root, shown, onStep, takeStill } = open();
    const finger = touch(root.querySelector(".cv-viewer__backdrop")!);
    finger.down(700);
    for (const x of [690, 660, 630, 600]) finger.move(x);
    finger.up(600);

    // The canvas gave the opened piece up once, after its still was taken.
    expect(onStep).toHaveBeenCalledTimes(1);
    expect(takeStill.mock.invocationCallOrder[0]).toBeLessThan(
      onStep.mock.invocationCallOrder[0],
    );
    expect(root).toHaveAttribute("aria-label", "Klaris");
    expect(root.querySelector(".cv-viewer__chip")).toHaveTextContent("Klaris");
    expect(root.querySelector(".cv-viewer__live")).toHaveTextContent(
      "Klaris, 3 of 4",
    );
    // Two back stays until the strip stops: a quick second flick can show it.
    expect(shown()).toEqual(["clip-0", "clip-1", "clip-2", "clip-3"]);
    // The new clip waits for the strip to stop.
    expect(
      root.querySelector('[data-media-id="clip-2"] video'),
    ).not.toBeInTheDocument();
  });

  it("springs back from a short, slow drag and from the last item", () => {
    const { root } = open(3);
    const finger = touch(root.querySelector(".cv-viewer__backdrop")!);
    finger.down(700);
    for (const x of [690, 660, 630, 600]) finger.move(x);
    finger.up(600);
    expect(root).toHaveAttribute("aria-label", "Linksys");

    finger.down(300);
    for (const x of [312, 316, 320]) finger.move(x, 400, 100);
    finger.up(320, 400, 200);
    expect(root).toHaveAttribute("aria-label", "Linksys");
  });

  it("leaves vertical drags, controls and the screen edge alone", () => {
    const { root, onStep } = open();
    const drags: [string, number, number][] = [
      [".cv-viewer__backdrop", 700, 500],
      [".cv-viewer__close", 700, 0],
      [".cv-viewer__chip", 700, 0],
      [".cv-viewer__backdrop", 10, 0],
    ];
    for (const [target, x, dy] of drags) {
      const finger = touch(root.querySelector(target)!);
      const way = x < 100 ? 1 : -1;
      finger.down(x, 300);
      for (const step of [1, 2, 3, 4]) {
        finger.move(x + way * 25 * step, 300 + (dy / 4) * step);
      }
      finger.up(x + way * 100, 300 + dy);
    }
    expect(onStep).not.toHaveBeenCalled();
    expect(root).toHaveAttribute("aria-label", "NIOD");
  });

  it("steps from the previous and next buttons, wrapping like the arrows", () => {
    const { root } = open(3);
    fireEvent.click(root.querySelector('[data-side="next"]')!);
    expect(root).toHaveAttribute("aria-label", "Google");
    fireEvent.click(root.querySelector('[data-side="previous"]')!);
    expect(root).toHaveAttribute("aria-label", "Linksys");
  });
});
