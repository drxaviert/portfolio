import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ForwardedRef, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CanvasItem } from "@/components/canvas/infinite-canvas";
import type { ImageMedia } from "@/lib/media-types";
import type { WorkMeta } from "@/lib/work";
import {
  resetCanvasReturn,
  saveCanvasReturn,
} from "@/components/canvas/return-memory";
import { CanvasReader } from "./canvas-reader";
import {
  DrawerActionsProvider,
  useEscToClose,
  type DrawerActions,
} from "./drawer-actions";

const releaseOpen = vi.hoisted(() => vi.fn());
const route = vi.hoisted(() => ({ pathname: "/work/work-playground" }));
const canvasExit = vi.hoisted(() =>
  vi.fn<() => Promise<void> | null>(() => Promise.resolve()),
);
const tileSelected = vi.hoisted(() => vi.fn(() => false));
const fadeOpen = vi.hoisted(() =>
  vi.fn<() => Promise<void> | null>(() => Promise.resolve()),
);

// The reader loads the canvas and viewer through next/dynamic. The mocked
// modules resolve long before a test renders, so this stand-in renders the
// loaded component synchronously and the specs keep their sync assertions.
vi.mock("next/dynamic", () => ({
  default: (
    loader: () => Promise<React.ComponentType<Record<string, unknown>>>,
  ) => {
    let Loaded: React.ComponentType<Record<string, unknown>> | null = null;

    void loader().then((component) => {
      Loaded = component;
    });

    return function Dynamic(props: Record<string, unknown>) {
      return Loaded ? <Loaded {...props} /> : null;
    };
  },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
}));

vi.mock("@/components/canvas/infinite-canvas", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return {
    InfiniteCanvas: forwardRef(function MockCanvas(
      {
        onOpen,
        onIntroStart,
        edgeBlur = true,
        edgeBlurSuppressed = false,
      }: {
        onOpen?: (
          index: number,
          startAt?: number,
          openRect?: unknown,
          canvasOwned?: boolean,
        ) => void;
        onIntroStart?: () => void;
        edgeBlur?: boolean;
        edgeBlurSuppressed?: boolean;
      },
      ref: ForwardedRef<unknown>,
    ) {
      useImperativeHandle(
        ref,
        () => ({
          releaseOpen,
          viewerShows: () => {},
          rectForIndex: () => null,
          reveal: () => {},
          handoff: () => {},
          closeTo: () => null,
          cancelClose: () => {},
          landClose: () => {},
          exit: canvasExit,
          fadeOpen,
          tileSelected,
        }),
        [],
      );

      return (
        <div
          data-canvas-stage
          data-edge-blur={edgeBlur ? "on" : "off"}
          data-edge-blur-suppressed={edgeBlurSuppressed ? "" : undefined}
        >
          <button
            type="button"
            onClick={() => onOpen?.(0, undefined, undefined, true)}
          >
            Simulate tile open
          </button>
          <button type="button" onClick={() => onIntroStart?.()}>
            Simulate intro start
          </button>
        </div>
      );
    }),
  };
});

vi.mock("@/components/canvas/focus-viewer", () => ({
  FocusViewer: ({
    open,
    canvasOwned,
    restored,
    onClosing,
    onClosed,
    onStep,
  }: {
    open?: boolean;
    canvasOwned?: boolean;
    restored?: string;
    onClosing?: (index: number) => void;
    onClosed?: () => void;
    onStep?: () => void;
  }) => (
    <div
      data-focus-viewer
      data-open={open || undefined}
      data-canvas-owned={canvasOwned || undefined}
      data-restored={restored}
    >
      <div className="cv-viewer__frame" />
      <p className="cv-viewer__caption">Caption</p>
      <span className="cv-viewer__close" />
      <button type="button" onClick={() => onStep?.()}>
        Simulate step
      </button>
      <button type="button" onClick={() => onClosing?.(0)}>
        Simulate closing
      </button>
      <button type="button" onClick={() => onClosed?.()}>
        Simulate close
      </button>
    </div>
  ),
}));

const meta = {
  tags: ["Motion/3D"],
  slug: "work-playground",
  title: "Work Playground",
  subtitle: "",
  year: "2026",
  role: "",
  summary: "",
  cover: "media:good-form-reel-3ab73b7312",
  hidden: false,
} as WorkMeta;

const items: CanvasItem[] = [];

const imageMedia: ImageMedia = {
  id: "test-image-0000000000",
  kind: "image",
  width: 1000,
  height: 1000,
  alt: "Test image",
  caption: "Test",
  createdAt: "2026-11-24T00:00:00.000Z",
  original: "test.webp",
  sources: [
    {
      format: "webp",
      width: 640,
      url: "https://media.example.com/test/w640.webp",
    },
  ],
  lqip: "",
};

const viewerItem: CanvasItem = {
  key: "test-0",
  project: "Test",
  media: imageMedia,
};

/** The drawer shell's Esc wiring around the reader, as in drawer-shell.tsx. */
function Drawer({
  close,
  stepBack,
  exit,
  children,
}: DrawerActions & { children: ReactNode }) {
  const guardEscape = useEscToClose(exit);

  return (
    <DrawerActionsProvider
      close={close}
      stepBack={stepBack}
      exit={exit}
      guardEscape={guardEscape}
    >
      {children}
    </DrawerActionsProvider>
  );
}

function renderViewerReader() {
  render(
    <Drawer close={vi.fn()} stepBack={vi.fn()} exit={vi.fn()}>
      <CanvasReader meta={meta} items={[viewerItem]} />
    </Drawer>,
  );

  const reader = document.querySelector<HTMLElement>(".cv-reader");
  if (!reader) throw new Error("missing reader");

  return reader;
}

function renderReader({ edgeBlur }: { edgeBlur?: boolean } = {}) {
  const close = vi.fn();
  const stepBack = vi.fn();
  const exit = vi.fn();

  const tree = () => (
    <Drawer close={close} stepBack={stepBack} exit={exit}>
      <CanvasReader meta={meta} items={items} edgeBlur={edgeBlur} />
    </Drawer>
  );
  const view = render(tree());

  return {
    close,
    stepBack,
    exit,
    unmount: view.unmount,
    rerender: () => view.rerender(tree()),
  };
}

function bottomBar() {
  const bar = document.querySelector<HTMLElement>(".cv-reader__bottom-bar");
  expect(bar).not.toBeNull();
  if (!bar) throw new Error("missing bottom bar");

  return bar;
}

beforeEach(() => {
  route.pathname = "/work/work-playground";
  canvasExit.mockReset();
  canvasExit.mockImplementation(() => Promise.resolve());
  fadeOpen.mockReset();
  fadeOpen.mockImplementation(() => Promise.resolve());
  tileSelected.mockReset();
  tileSelected.mockReturnValue(false);
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

describe("CanvasReader breadcrumb bar", () => {
  it("puts the shared breadcrumb and the hint in one bottom chip", () => {
    renderViewerReader();

    const bar = bottomBar();
    expect(bar).toHaveClass("cv-reader__pill");
    expect(bar).toHaveTextContent("Drag or scroll · Click to open");

    const nav = within(bar).getByRole("navigation", { name: "Breadcrumb" });
    expect(nav.closest(".cv-reader__pill")).toBe(bar);
    expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(within(nav).getByRole("link", { name: "Work" })).toHaveAttribute(
      "href",
      "/work",
    );
    expect(
      within(nav)
        .getByText("Work Playground", {
          selector: ".breadcrumb-text",
        })
        .closest(".breadcrumb-current")!,
    ).toHaveAttribute("aria-current", "page");
    expect(nav.querySelectorAll(".breadcrumb-sep").length).toBe(2);

    expect(bar).not.toHaveTextContent("←");
    expect(document.querySelector(".cv-reader__back")).toBeNull();
    expect(document.querySelector(".cv-reader__hint")).toBeNull();
    expect(document.querySelector(".cv-reader")).not.toHaveAttribute(
      "data-crumbs",
    );
  });

  it("steps back from Work without the per-tile canvas exit", async () => {
    const { close, stepBack } = renderReader();

    fireEvent.click(screen.getByRole("link", { name: "Work" }));
    expect(canvasExit).not.toHaveBeenCalled();
    await waitFor(() => expect(stepBack).toHaveBeenCalledTimes(1));
    expect(close).not.toHaveBeenCalled();
    expect(document.querySelector(".cv-reader")).toHaveAttribute(
      "data-leaving",
      "quick",
    );
  });

  it("plays the canvas exit before Home closes the drawer", async () => {
    const { close } = renderReader();

    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  });

  it("keeps the breadcrumb's glide animation inside the chip", () => {
    renderViewerReader();

    const bar = bottomBar();
    const home = within(bar).getByRole("link", { name: "Home" });
    const work = within(bar).getByRole("link", { name: "Work" });

    Object.defineProperty(home, "offsetWidth", { value: 40 });
    Object.defineProperty(home, "offsetLeft", { value: 0 });
    Object.defineProperty(work, "offsetWidth", { value: 40 });
    Object.defineProperty(work, "offsetLeft", { value: 56 });

    fireEvent.pointerEnter(home, { pointerType: "mouse" });
    expect(bar.querySelector(".nav-glide")).toHaveAttribute("data-visible");

    fireEvent.pointerEnter(work, { pointerType: "mouse" });
    expect(bar.querySelector(".nav-glide")).toHaveAttribute("data-visible");
  });

  it("drops the Cathy Dolle credit", () => {
    renderViewerReader();

    expect(screen.queryByText(/Cathy Dolle/)).toBeNull();
    expect(document.querySelector(".cv-reader__credit")).toBeNull();
  });
});

describe("CanvasReader Esc", () => {
  it("exits from the idle grid, then runs the drawer's Esc once", async () => {
    const { exit } = renderReader();

    const first = fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "Escape" });

    expect(first).toBe(false);
    expect(canvasExit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(exit).toHaveBeenCalledTimes(1));
  });

  it("leaves Esc to a selected tile", async () => {
    tileSelected.mockReturnValue(true);
    const { exit } = renderReader();
    // The canvas's own grid handler takes Esc to clear the selection.
    const clearSelection = (event: KeyboardEvent) => event.preventDefault();
    window.addEventListener("keydown", clearSelection, true);

    try {
      fireEvent.keyDown(window, { key: "Escape" });
    } finally {
      window.removeEventListener("keydown", clearSelection, true);
    }

    expect(canvasExit).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(exit).not.toHaveBeenCalled();
  });

  it("hands a passed Esc straight to the drawer, with no exit", () => {
    tileSelected.mockReturnValue(true);
    const { exit } = renderReader();

    fireEvent.keyDown(window, { key: "Escape" });

    expect(canvasExit).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledTimes(1);
  });

  function renderOpenTile() {
    const stepBack = vi.fn();
    render(
      <Drawer close={vi.fn()} stepBack={stepBack} exit={vi.fn()}>
        <CanvasReader meta={meta} items={[viewerItem]} />
      </Drawer>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Simulate tile open" }));

    return stepBack;
  }

  /** jsdom has no Web Animations: record what the exit animates. */
  function stubAnimate() {
    const calls: {
      element: Element;
      frames: Keyframe[];
      options: KeyframeAnimationOptions;
    }[] = [];
    const animate = vi.fn(function (
      this: Element,
      frames: Keyframe[],
      options: KeyframeAnimationOptions,
    ) {
      calls.push({ element: this, frames, options });
      return {
        finished: Promise.resolve(),
        cancel: () => {},
      } as unknown as Animation;
    });
    Object.defineProperty(HTMLElement.prototype, "animate", {
      configurable: true,
      writable: true,
      value: animate,
    });

    return {
      calls,
      restore: () => {
        delete (HTMLElement.prototype as { animate?: unknown }).animate;
      },
    };
  }
  it("fades and defocuses the content layers, not the reader, on the pills' exit", async () => {
    const anim = stubAnimate();
    const stepBack = renderOpenTile();

    fireEvent.click(screen.getByRole("link", { name: "Work" }));

    // No per-tile exit, no chrome-first beat.
    expect(fadeOpen).not.toHaveBeenCalled();
    expect(canvasExit).not.toHaveBeenCalled();

    const targets = anim.calls.map((call) => call.element);
    const reader = document.querySelector(".cv-reader");
    // The grid stage, the bottom pill and the viewer chrome; the reader (and
    // so the background it sits on) is never animated.
    expect(targets).not.toContain(reader);
    expect(targets).toContain(document.querySelector(".cv-reader__stage"));
    expect(targets).toContain(document.querySelector(".cv-reader__bottom-bar"));
    expect(targets).toContain(document.querySelector(".cv-viewer__caption"));
    expect(targets).toContain(document.querySelector(".cv-viewer__close"));

    for (const call of anim.calls) {
      expect(call.options).toMatchObject({
        duration: 160,
        easing: "ease-in",
      });
      expect(call.frames[1]).toMatchObject({
        opacity: 0,
        filter: "blur(16px)",
      });
      expect(call.frames[1]).not.toHaveProperty("transform");
    }
    await waitFor(() => expect(stepBack).toHaveBeenCalledTimes(1));
    anim.restore();
  });

  it("ignores a repeat breadcrumb click while the fade runs", async () => {
    const anim = stubAnimate();
    const stepBack = renderOpenTile();

    fireEvent.click(screen.getByRole("link", { name: "Work" }));
    const played = anim.calls.length;
    fireEvent.click(screen.getByRole("link", { name: "Work" }));

    expect(anim.calls).toHaveLength(played);
    await waitFor(() => expect(stepBack).toHaveBeenCalledTimes(1));
    anim.restore();
  });

  it("leaves a modified breadcrumb click to the browser", () => {
    const anim = stubAnimate();
    const stepBack = renderOpenTile();

    fireEvent.click(screen.getByRole("link", { name: "Work" }), {
      metaKey: true,
    });

    expect(anim.calls).toHaveLength(0);
    expect(stepBack).not.toHaveBeenCalled();
    anim.restore();
  });

  it("leaves Esc to an open viewer", () => {
    renderViewerReader();
    fireEvent.click(screen.getByRole("button", { name: "Simulate tile open" }));

    fireEvent.keyDown(window, { key: "Escape" });

    expect(canvasExit).not.toHaveBeenCalled();
    expect(fadeOpen).not.toHaveBeenCalled();
  });
});

describe("CanvasReader chrome entrance", () => {
  it("holds the bottom chrome until the canvas intro starts", () => {
    const reader = renderViewerReader();

    expect(reader).toHaveAttribute("data-chrome", "pending");

    fireEvent.click(
      screen.getByRole("button", { name: "Simulate intro start" }),
    );

    expect(reader).toHaveAttribute("data-chrome", "in");
  });

  it("runs wd-work-soft once (7px rise, 8px defocus, --ease-calm) and nothing under reduced motion", () => {
    const readerCss = readFileSync(
      join(process.cwd(), "src/components/work/canvas-reader.css"),
      "utf8",
    );

    expect(readerCss).toMatch(
      /--cv-chrome-duration: var\(--duration-medium-8\);/,
    );
    expect(readerCss).toMatch(/--cv-chrome-ease: var\(--ease-calm\);/);
    expect(readerCss).toMatch(
      /@keyframes cv-chrome-in \{\s*from \{\s*opacity: 0;\s*transform: translateY\(7px\);\s*filter: blur\(8px\);/,
    );
    expect(readerCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.cv-reader\[data-chrome="in"\] \.cv-reader__bottom-bar \{\s*animation: none;/,
    );
  });
});

describe("CanvasReader viewer staging", () => {
  it("keeps a canvas-owned open uncovered and clears the state after close", () => {
    const reader = renderViewerReader();

    fireEvent.click(screen.getByRole("button", { name: "Simulate tile open" }));
    expect(reader).toHaveAttribute("data-viewing");
    expect(reader).toHaveAttribute("data-canvas-viewing");

    fireEvent.click(screen.getByRole("button", { name: "Simulate closing" }));
    expect(reader).toHaveAttribute("data-closing");
    expect(reader).toHaveAttribute("data-canvas-viewing");

    fireEvent.click(screen.getByRole("button", { name: "Simulate close" }));
    expect(reader).not.toHaveAttribute("data-viewing");
    expect(reader).not.toHaveAttribute("data-closing");
    expect(reader).not.toHaveAttribute("data-canvas-viewing");
  });

  it("dims and covers the canvas for a DOM-viewer close after a step", () => {
    const reader = renderViewerReader();

    fireEvent.click(screen.getByRole("button", { name: "Simulate tile open" }));
    fireEvent.click(screen.getByRole("button", { name: "Simulate step" }));

    expect(reader).toHaveAttribute("data-viewing");
    expect(reader).not.toHaveAttribute("data-canvas-viewing");

    fireEvent.click(screen.getByRole("button", { name: "Simulate closing" }));
    expect(reader).toHaveAttribute("data-closing");
    expect(reader).not.toHaveAttribute("data-canvas-viewing");

    fireEvent.click(screen.getByRole("button", { name: "Simulate close" }));
    expect(reader).not.toHaveAttribute("data-viewing");
    expect(reader).not.toHaveAttribute("data-closing");
    expect(reader).not.toHaveAttribute("data-canvas-viewing");
  });

  it("asks the canvas to drop the canvas-owned focus when the viewer steps", () => {
    releaseOpen.mockClear();
    renderViewerReader();

    fireEvent.click(screen.getByRole("button", { name: "Simulate tile open" }));
    expect(releaseOpen).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Simulate step" }));
    expect(releaseOpen).toHaveBeenCalledTimes(1);
  });
});

describe("CanvasReader bottom bar stacking", () => {
  it("keeps the breadcrumb bar above the fixed focus viewer", () => {
    const readerCss = readFileSync(
      join(process.cwd(), "src/components/work/canvas-reader.css"),
      "utf8",
    );
    const viewerCss = readFileSync(
      join(process.cwd(), "src/components/canvas/focus-viewer.css"),
      "utf8",
    );
    const barZ = Number(
      readerCss.match(/\.cv-reader__bottom-bar \{[\s\S]*?z-index: (\d+)/)?.[1],
    );
    const viewerZ = Number(
      viewerCss.match(/\.cv-viewer \{[\s\S]*?z-index: (\d+)/)?.[1],
    );

    expect(barZ).toBeGreaterThan(viewerZ);
  });
});

describe("CanvasReader edge blur", () => {
  it("passes the edge blur and viewer suppression to the canvas", () => {
    renderViewerReader();

    const stage = document.querySelector("[data-canvas-stage]");
    expect(stage).toHaveAttribute("data-edge-blur", "on");
    expect(stage).not.toHaveAttribute("data-edge-blur-suppressed");

    fireEvent.click(screen.getByRole("button", { name: "Simulate tile open" }));
    expect(stage).toHaveAttribute("data-edge-blur-suppressed");
  });

  it("turns the canvas effect off for the edgeblur=off A/B view", () => {
    renderReader({ edgeBlur: false });

    expect(document.querySelector("[data-canvas-stage]")).toHaveAttribute(
      "data-edge-blur",
      "off",
    );
  });
});

/** An exit the test finishes by hand, as the canvas's last tile fading out. */
function heldExit() {
  let finish = () => {};
  canvasExit.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );

  return () => act(async () => finish());
}

describe("CanvasReader exit hand-off", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("leaves Esc to a popover that took it first", async () => {
    const { exit } = renderReader();
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") event.preventDefault();
    };
    document.addEventListener("keydown", dismiss);

    try {
      fireEvent.keyDown(document.body, { key: "Escape" });
    } finally {
      document.removeEventListener("keydown", dismiss);
    }

    expect(canvasExit).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(exit).not.toHaveBeenCalled();
  });

  it("plays the exit even after the drawer re-registers its Esc listener", async () => {
    const tree = (exit: () => void) => (
      <Drawer close={vi.fn()} stepBack={vi.fn()} exit={exit}>
        <CanvasReader meta={meta} items={items} />
      </Drawer>
    );
    const first = vi.fn();
    const view = render(tree(first));
    // A new drawer exit (e.g. onIndex flipped) re-adds its window listener
    // after the reader's effects: the order must not decide who goes first.
    const next = vi.fn();
    view.rerender(tree(next));

    fireEvent.keyDown(window, { key: "Escape" });

    expect(canvasExit).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
    await waitFor(() => expect(next).toHaveBeenCalledTimes(1));
    expect(first).not.toHaveBeenCalled();
  });

  it("drops the held Esc exit when Back lands elsewhere mid-exit", async () => {
    const finish = heldExit();
    const { exit, rerender } = renderReader();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(canvasExit).toHaveBeenCalledTimes(1);

    // Back went through (the exit's own hand-off is not held) and the route
    // is now /work; the canvas is disposed, which ends its exit.
    route.pathname = "/work";
    rerender();
    await finish();

    expect(exit).not.toHaveBeenCalled();
  });

  it("drops the held action when the reader unmounts mid-exit", async () => {
    vi.useFakeTimers();
    const finish = heldExit();
    const { exit, unmount } = renderReader();

    fireEvent.keyDown(window, { key: "Escape" });
    unmount();
    await finish();
    vi.advanceTimersByTime(2000);

    expect(exit).not.toHaveBeenCalled();
  });

  it("caps the exit at 1.2s when frames stop", () => {
    vi.useFakeTimers();
    heldExit();
    const { exit } = renderReader();

    fireEvent.keyDown(window, { key: "Escape" });
    act(() => {
      vi.advanceTimersByTime(1199);
    });
    expect(exit).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(exit).toHaveBeenCalledTimes(1);
  });
});

describe("CanvasReader browser Back (Navigation API)", () => {
  function stubNavigation() {
    const navigation = Object.assign(new EventTarget(), {
      traverseTo: vi.fn((key: string) => {
        void key;
        return { finished: Promise.resolve() };
      }),
    });
    vi.stubGlobal("navigation", navigation);

    return navigation;
  }

  function traverse(
    navigation: EventTarget,
    { key = "entry-work", cancelable = true } = {},
  ) {
    const event = Object.assign(new Event("navigate", { cancelable }), {
      navigationType: "traverse",
      destination: { key, url: "http://localhost/work" },
    });
    navigation.dispatchEvent(event);

    return event;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("holds Back, plays the exit, then replays the same traversal once", async () => {
    const navigation = stubNavigation();
    const finish = heldExit();
    const { close, stepBack } = renderReader();

    const held = traverse(navigation);
    expect(held.defaultPrevented).toBe(true);
    expect(canvasExit).toHaveBeenCalledTimes(1);
    expect(navigation.traverseTo).not.toHaveBeenCalled();

    await finish();
    expect(navigation.traverseTo).toHaveBeenCalledWith("entry-work");

    // The replayed traversal is let through, and does not restart the exit.
    const replay = traverse(navigation);
    expect(replay.defaultPrevented).toBe(false);
    expect(canvasExit).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
    expect(stepBack).not.toHaveBeenCalled();
  });

  it("lets a non-cancelable traversal through without the exit", () => {
    const navigation = stubNavigation();
    renderViewerReader();

    const passed = traverse(navigation, { cancelable: false });

    expect(passed.defaultPrevented).toBe(false);
    expect(canvasExit).not.toHaveBeenCalled();
  });

  it("lets Back through during an exit already running", () => {
    const navigation = stubNavigation();
    heldExit();
    renderViewerReader();

    fireEvent.keyDown(window, { key: "Escape" });
    const passed = traverse(navigation);

    expect(passed.defaultPrevented).toBe(false);
    expect(canvasExit).toHaveBeenCalledTimes(1);
    expect(navigation.traverseTo).not.toHaveBeenCalled();
  });

  it("forgets a pending replay when the study is shown again", async () => {
    const navigation = stubNavigation();
    const finish = heldExit();
    const { rerender } = renderReader();

    traverse(navigation);
    await finish();
    expect(navigation.traverseTo).toHaveBeenCalledTimes(1);

    // The replay never fired a navigate (it went to the current entry). The
    // study leaves and comes back: the next Back to that key plays the exit.
    route.pathname = "/work";
    rerender();
    route.pathname = "/work/work-playground";
    rerender();
    heldExit();

    const again = traverse(navigation);
    expect(again.defaultPrevented).toBe(true);
    expect(canvasExit).toHaveBeenCalledTimes(2);
  });
});

describe("CanvasReader bottom pill ring", () => {
  it("is a ring host with the home cards' ring layers", () => {
    renderViewerReader();

    const bar = document.querySelector(".cv-reader__bottom-bar");
    expect(bar).toHaveClass("ring-host");
    expect(bar?.querySelector(".ring-frame .ring-glow")).not.toBeNull();
    expect(bar?.querySelector(".ring-surface")).not.toBeNull();
  });
});

describe("CanvasReader return with a work left open (pf-h2p.67)", () => {
  afterEach(resetCanvasReturn);

  function leftWith(open: { key: string; slide: boolean } | null) {
    saveCanvasReturn(
      { box: "", width: 1, height: 1 },
      {
        layoutKey: "",
        pitchX: 1,
        pitchY: 1,
        halfX: 1,
        halfY: 1,
        tiles: [],
      },
      { x: 0, y: 0 },
      new Map(),
      open && { ...open, tile: { x: 0, y: 0 } },
    );
  }

  const viewer = () =>
    document.querySelector<HTMLElement>("[data-focus-viewer]")!;
  const reader = () => document.querySelector<HTMLElement>(".cv-reader")!;

  it.each([
    ["the canvas's own open", false, "canvas"],
    ["a stepped-to slide", true, "slide"],
  ])("mounts with the viewer already up: %s", (_, slide, restored) => {
    leftWith({ key: viewerItem.key, slide });
    renderViewerReader();

    expect(viewer()).toHaveAttribute("data-open");
    expect(viewer()).toHaveAttribute("data-restored", restored);
    expect(reader()).toHaveAttribute("data-viewing");
    expect(reader().hasAttribute("data-canvas-viewing")).toBe(!slide);
  });

  it("returns closed when it was closed before leaving", () => {
    leftWith(null);
    renderViewerReader();

    expect(viewer()).not.toHaveAttribute("data-open");
    expect(reader()).not.toHaveAttribute("data-viewing");
  });
});
