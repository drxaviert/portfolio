/* eslint-disable @next/next/no-html-link-for-pages -- the anchors below are DOM
   fixtures, not routes: plain anchors keep the focus trap's own `a[href]`
   selector and the morph's `[data-work-card]` lookup under test. */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Activity,
  createRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode, RefObject } from "react";
import { Breadcrumb } from "./breadcrumb";
import { DrawerShell } from "./drawer-shell";
import { eventTime, pressOn } from "@/components/overlay/test-press";
import { CAROUSEL_EASE, CAROUSEL_OPEN_S } from "./carousel-step";
import { ENTER_WITH_PANEL } from "./enter-with-panel";
import { flipFrom } from "./morph";
import type { Box } from "./morph";
import { requestReaderClose } from "@/components/nav/nav-flight";
import { onRouterTransitionStart } from "@/instrumentation-client";

const mocks = vi.hoisted(() => ({
  animate: vi.fn(),
  releaseElement: vi.fn(),
  reduce: false,
  pathname: "/work",
  back: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  go: vi.fn(),
}));

vi.mock("motion/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("motion/react")>();

  return {
    ...actual,
    animate: mocks.animate as unknown as typeof actual.animate,
    releaseElement:
      mocks.releaseElement as unknown as typeof actual.releaseElement,
    useReducedMotion: () => mocks.reduce,
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({
    back: mocks.back,
    push: mocks.push,
    replace: mocks.replace,
  }),
}));

const STUDY = "/work/ai-agents-google";
const PANEL: Box = { left: 0, top: 0, width: 1408, height: 868 };
const CARD: Box = { left: 100, top: 200, width: 753, height: 416 };
const CAPSULE: Box = { left: 800, top: 700, width: 56, height: 32 };

function toDomRect(box: Box): DOMRect {
  return {
    ...box,
    right: box.left + box.width,
    bottom: box.top + box.height,
    x: box.left,
    y: box.top,
    toJSON: () => box,
  } as DOMRect;
}

function panelElement() {
  return document.querySelector<HTMLElement>(".wd-reader-panel")!;
}

function layerElement() {
  return document.querySelector<HTMLElement>(".wd-expand-layer")!;
}

function placeCard(rect: Box = CARD, slug = "ai-agents-google") {
  const card = document.createElement("a");
  card.href = `/work/${slug}`;
  card.dataset.workCard = slug;
  card.getBoundingClientRect = () => toDomRect(rect);
  document.body.append(card);

  return card;
}

function placeDock() {
  const dock = document.createElement("div");
  dock.dataset.navDock = "";
  dock.innerHTML = `<a href="/" aria-label="Home">Home</a><a href="/work" aria-label="Work">Work</a><a href="/play" aria-label="Play">Play</a><a href="/about" aria-label="About">About</a>`;

  const work = dock.querySelector<HTMLElement>('a[aria-label="Work"]')!;
  work.getBoundingClientRect = () => toDomRect(CAPSULE);

  document.body.append(dock);

  return dock;
}

/** A minimal study: the shell only needs a heading to label the dialog. */
function Study() {
  return (
    <div>
      <h1 id="wd-drawer-title" tabIndex={-1}>
        Systems in motion
      </h1>
      <a href="/work" className="wd-rail-work">
        Work
      </a>
    </div>
  );
}

function Index() {
  return (
    <div>
      <h1 id="wd-drawer-title" tabIndex={-1}>
        Work
      </h1>
      <a href="/work/ai-agents-google">Systems in motion</a>
    </div>
  );
}

function renderDrawer(
  pathname: string,
  children: ReactNode = <Index />,
  options: { resting?: boolean; inApp?: boolean } = {},
) {
  mocks.pathname = pathname;
  window.history.replaceState(
    options.inApp === false ? {} : { workOverlay: true },
    "",
    pathname,
  );

  return render(
    <DrawerShell resting={options.resting ?? false}>{children}</DrawerShell>,
  );
}

async function renderOpen(pathname = "/work", children: ReactNode = <Index />) {
  const view = renderDrawer(pathname, children);

  // `data-phase="open"` is written in the commit, but the landing's passive
  // effects (inert homepage, focus trap, title focus) run in a later Scheduler
  // task whenever React yields its 5ms slice — routine on a loaded runner. Wait
  // for the inert homepage too: it is one of those effects, and React flushes
  // all of a commit's passive effects together.
  await waitFor(() => {
    expect(layerElement()).toHaveAttribute("data-phase", "open");
    expect(document.querySelector("[data-home-root]")).toHaveAttribute("inert");
  });

  return view;
}

const nativeRect = HTMLElement.prototype.getBoundingClientRect;
const nativeRects = Element.prototype.getClientRects;
const nativeScrollTop = Object.getOwnPropertyDescriptor(
  Element.prototype,
  "scrollTop",
)!;

/**
 * jsdom keeps whatever `scrollTop` you assign, even on a detached node. A
 * browser clamps to the scrollable range, and an element with no layout box has
 * a scroll height of 0, so a write made before the copy is in the document
 * lands on 0 — the bug this models. Without it, the regression test below would
 * pass on the old code.
 */
function modelBrowserScrolling() {
  const offsets = new WeakMap<HTMLElement, number>();
  const isScroller = (element: HTMLElement) =>
    element.matches?.(".wd-reader-scroll, .wd-index-scroll") ?? false;
  const range = (element: HTMLElement) =>
    element.isConnected ? { height: 2000, view: 600 } : { height: 0, view: 0 };

  Object.defineProperty(HTMLElement.prototype, "scrollTop", {
    configurable: true,
    get(this: HTMLElement) {
      if (!isScroller(this)) return nativeScrollTop.get!.call(this);

      const { height, view } = range(this);

      return height === 0 ? 0 : Math.min(offsets.get(this) ?? 0, height - view);
    },
    set(this: HTMLElement, value: number) {
      if (!isScroller(this)) {
        nativeScrollTop.set!.call(this, value);

        return;
      }

      const { height, view } = range(this);

      offsets.set(
        this,
        height === 0 ? 0 : Math.max(0, Math.min(value, height - view)),
      );
    },
  });
}

function ScrolledIndex() {
  return (
    <div>
      <h1 id="wd-drawer-title" tabIndex={-1}>
        Work
      </h1>
      <div className="wd-index-scroll">
        <a href="/work/ai-agents-google">Systems in motion</a>
      </div>
    </div>
  );
}

const RECT = {
  x: 0,
  y: 0,
  top: 0,
  left: 0,
  right: 10,
  bottom: 10,
  width: 10,
  height: 10,
  toJSON: () => ({}),
} as DOMRect;
const RECT_LIST = {
  length: 1,
  0: RECT,
  item: () => RECT,
} as unknown as DOMRectList;

beforeEach(() => {
  mocks.animate.mockReset();
  mocks.animate.mockReturnValue({
    finished: Promise.resolve(),
    complete: vi.fn(),
    stop: vi.fn(),
    cancel: vi.fn(),
  });
  mocks.releaseElement.mockReset();
  mocks.reduce = false;
  mocks.back.mockReset();
  mocks.push.mockReset();
  mocks.replace.mockReset();
  mocks.go.mockReset();
  vi.spyOn(window.history, "go").mockImplementation(mocks.go);

  window.sessionStorage.clear();
  document.documentElement.removeAttribute("data-entrance-played");

  // Motion's own animations land at once: jsdom has no compositor. The swap's
  // fades are CSS and Web Animations (see the cross-fade test, which runs with
  // this off), and the real durations are asserted where they are set.
  MotionGlobalConfig.instantAnimations = true;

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

  HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.classList?.contains("wd-reader-panel")) return toDomRect(PANEL);

    return nativeRect.call(this);
  };

  // jsdom has no layout: a connected node counts as rendered, except the ones a
  // test marks with `data-unrendered` (the reader's hidden mobile controls).
  Element.prototype.getClientRects = function () {
    if (!this.isConnected || this.hasAttribute("data-unrendered")) {
      return { length: 0, item: () => null } as unknown as DOMRectList;
    }

    return RECT_LIST;
  };

  placeDock();
  // As in the live page: the home root sits inside wrappers, not under body.
  const wrapper = document.createElement("div");
  const main = document.createElement("main");
  main.dataset.homeRoot = "";
  wrapper.append(main);
  document.body.append(wrapper);
});

afterEach(() => {
  // jsdom drives requestAnimationFrame from one Node setInterval that it makes
  // when the first callback is queued and clears only when none are pending. If
  // that interval is made under fake timers and real timers come back before it
  // clears, jsdom believes it is still running and never makes another, so every
  // later rAF in the worker hangs (the "returns focus" test, then everything
  // after it, timing out). Let the fake interval drain while it can still fire:
  // until nothing is pending, not a fixed number of rounds.
  let stranded = 0;

  if (vi.isFakeTimers()) {
    for (let i = 0; i < 50 && vi.getTimerCount() > 0; i += 1) {
      vi.runOnlyPendingTimers();
    }
    stranded = vi.getTimerCount();
  }

  vi.useRealTimers();
  MotionGlobalConfig.instantAnimations = false;
  HTMLElement.prototype.getBoundingClientRect = nativeRect;
  Element.prototype.getClientRects = nativeRects;
  delete (HTMLElement.prototype as { scrollTop?: unknown }).scrollTop;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();

  // Fail here, in the test that left them, rather than as timeouts in every
  // later test of this worker.
  if (stranded > 0) {
    throw new Error(`${stranded} fake timer(s) still pending after the drain`);
  }
});

describe("DrawerShell", () => {
  it("is one panel, labelled by the content it is showing", async () => {
    await renderOpen();

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBe(panelElement());
    // The nav is the dialog's sibling in the root layout: aria-modal would
    // remove it from the accessibility tree.
    expect(dialog).not.toHaveAttribute("aria-modal");
    expect(dialog).toHaveAccessibleName("Work");
  });

  it("relabels the same panel when the content becomes a study", async () => {
    const view = await renderOpen();
    const panel = panelElement();

    mocks.pathname = STUDY;
    window.history.replaceState({}, "", STUDY);
    view.rerender(
      <DrawerShell>
        <Study />
      </DrawerShell>,
    );

    await waitFor(() =>
      expect(screen.getByRole("dialog")).toHaveAccessibleName(
        "Systems in motion",
      ),
    );
    expect(panelElement()).toBe(panel);
  });

  it("cross-fades: the old view stays, frozen, while the new one fades in", async () => {
    // This test runs with Motion's instant animations OFF: the swap must not
    // depend on a library animation landing, and the two views must coexist.
    MotionGlobalConfig.instantAnimations = false;

    // The copy's fade is a Web Animation; hold it open so the frozen view can be
    // inspected the way a frame in a browser would show it.
    const nativeAnimate = Element.prototype.animate;
    let finish!: () => void;
    Element.prototype.animate = vi.fn(() => ({
      finished: new Promise<void>((resolve) => {
        finish = resolve;
      }),
      cancel: vi.fn(),
      play: vi.fn(),
      pause: vi.fn(),
    })) as unknown as Element["animate"];

    const view = await renderOpen();
    const panel = panelElement();

    mocks.pathname = STUDY;
    window.history.replaceState({ keep: true }, "", STUDY);
    view.rerender(
      <DrawerShell>
        <Study />
      </DrawerShell>,
    );

    const views = [
      ...document.querySelectorAll<HTMLElement>(".wd-drawer-view"),
    ];
    // Two views at once: the incoming one (fading in) and the outgoing copy.
    expect(views).toHaveLength(2);

    const [incoming, outgoing] = views;

    expect(incoming).toHaveAttribute("data-enter");
    expect(incoming.querySelector("h1")?.textContent).toBe("Systems in motion");
    expect(outgoing).toHaveAttribute("data-leave");
    // The copy is the view that was on screen: the index's own heading, not the
    // new study's.
    expect(outgoing.querySelector("h1")?.textContent).toBe("Work");
    expect(outgoing.querySelector("#wd-drawer-title")).toBeNull();
    // It is a picture: hidden from AT, inert, and it takes no clicks.
    expect(outgoing).toHaveAttribute("aria-hidden", "true");
    expect(outgoing).toHaveAttribute("inert");
    expect(outgoing.querySelector("[id]")).toBeNull();
    // The panel never moves.
    expect(panelElement()).toBe(panel);
    expect(panel.style.transform).toBe("");

    act(() => finish());

    await waitFor(() =>
      expect(document.querySelectorAll(".wd-drawer-view")).toHaveLength(1),
    );

    Element.prototype.animate = nativeAnimate;
  });

  it("leaves mid-entrance from what the page showed, not from full (pf-3x9.157)", async () => {
    // Only an element still in the document has animations to read, as in a
    // browser: a copy taken after React removed the view would find none.
    const proto = Element.prototype;
    const { animate, getAnimations } = proto;
    const fade = vi.fn(() => ({
      finished: new Promise<void>(() => {}),
      cancel: vi.fn(),
    }));
    proto.animate = fade as unknown as Element["animate"];
    proto.getAnimations = function (this: Element) {
      if (!this.isConnected || !this.matches(".wd-drawer-view")) return [];
      const running = (animationName: string, target: Element | null) => ({
        animationName,
        effect: { target, pseudoElement: null },
      });

      return [
        running("wd-view-in", this),
        running("wd-enter-fade", this.querySelector("h1")),
      ] as unknown as Animation[];
    };

    try {
      const page = (
        <DrawerShell>
          <div className={ENTER_WITH_PANEL}>
            <Study />
          </div>
        </DrawerShell>
      );
      mocks.pathname = STUDY;
      window.history.replaceState({ keep: true }, "", STUDY);
      const view = render(page);
      const live = document.querySelector<HTMLElement>(".wd-drawer-view")!;
      live.style.opacity = "0.5";
      const title = live.querySelector<HTMLElement>("h1")!;
      title.style.opacity = "0.3";
      title.style.transform = "translateY(4px)";
      title.style.filter = "blur(4px)";

      mocks.pathname = "/about";
      window.history.replaceState({ keep: true }, "", "/about");
      view.rerender(
        <DrawerShell>
          <Index />
        </DrawerShell>,
      );

      const copy = document.querySelector<HTMLElement>("[data-leave]")!;
      expect(copy.querySelector("h1")).toHaveStyle({
        opacity: "0.3",
        transform: "translateY(4px)",
        filter: "blur(4px)",
      });
      expect(fade).toHaveBeenCalledWith(
        [{ opacity: "0.5" }, { opacity: 0 }],
        expect.objectContaining({ duration: 160 }),
      );
    } finally {
      proto.animate = animate;
      proto.getAnimations = getAnimations;
    }
  });

  it("copies a page before it takes its own entrance off", async () => {
    // Any page: the copy is told what each part showed (view-snapshot.ts), so it
    // is taken while the entrance is still there to read.
    function Page() {
      const root = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => {
        const element = root.current!;
        element.dataset.workAnim = "on";

        return () => void delete element.dataset.workAnim;
      }, []);

      return <div ref={root} data-testid="page" />;
    }
    const nativeAnimate = Element.prototype.animate;
    Element.prototype.animate = vi.fn(() => ({
      finished: new Promise<void>(() => {}),
      cancel: vi.fn(),
    })) as unknown as Element["animate"];
    try {
      const view = await renderOpen("/work", <Page />);
      mocks.pathname = STUDY;
      window.history.replaceState({ keep: true }, "", STUDY);
      view.rerender(
        <DrawerShell>
          <Study />
        </DrawerShell>,
      );

      expect(
        document
          .querySelector("[data-leave] [data-testid=page]")!
          .getAttribute("data-work-anim"),
      ).toBe("on");
    } finally {
      Element.prototype.animate = nativeAnimate;
    }
  });

  it("shows a snapshot's content at rest instead of replaying the entrance", () => {
    // The copy and the ghost still sit under a `data-reveal="on"` layer, so the
    // reader entrance matches their blocks again and restarts them blurred and
    // 10px low. jsdom does not apply the imported stylesheet's cascade, so the
    // rule is checked at the source, the same way home-nav.test.tsx checks its
    // touch targets.
    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "drawer-shell.css"),
      "utf8",
    );

    const rule = css.match(
      // Parallax layers are left out: scroll drives them, and the copy keeps it.
      /\[data-leave\] \*:not\(\.parallax-layer\),\s*\[data-exit-ghost\] \.wd-drawer-view \*:not\(\.parallax-layer\)\s*\{([^}]*)\}/,
    );

    expect(rule).not.toBeNull();
    expect(rule![1]).toMatch(/animation: none !important;/);
    expect(rule![1]).toMatch(/transition: none !important;/);

    // Only the content is neutralised. The copy's fade is a Web Animation on
    // the view, and the ghost's backdrop fade and panel flight are the drawer's
    // own close, so the containers keep their own rules.
    expect(css).toMatch(
      /\.wd-drawer-view\[data-leave\] \{[^}]*pointer-events: none;/,
    );
    expect(css).toMatch(
      /\.wd-expand-layer\[data-phase="closing"\] \.wd-expand-backdrop \{[^}]*wd-backdrop-out/,
    );
    // A closed shell is off the screen while a slow route exit is still on its
    // way; visibility keeps the panel's box for the next open's FLIP.
    expect(css).toMatch(
      /\.wd-expand-layer\[data-phase="closed"\] \{[^}]*visibility: hidden;/,
    );
  });

  it("keeps the scroll position on the copy it fades out", async () => {
    // The copy is cloned after React detaches the old view, and a detached
    // scroller reports 0, so the position has to be carried over rather than
    // read at swap time. Model the browser's clamp for the test.
    modelBrowserScrolling();

    // Hold the copy's fade open, or it removes itself before the assertion.
    const nativeAnimate = Element.prototype.animate;
    Element.prototype.animate = vi.fn(() => ({
      finished: new Promise<void>(() => {}),
      cancel: vi.fn(),
    })) as unknown as Element["animate"];

    const view = await renderOpen("/work", <ScrolledIndex />);

    const live = document.querySelector<HTMLElement>(".wd-index-scroll")!;
    live.scrollTop = 900;
    fireEvent.scroll(live);
    expect(live.scrollTop).toBe(900);

    mocks.pathname = STUDY;
    window.history.replaceState({}, "", STUDY);
    view.rerender(
      <DrawerShell>
        <Study />
      </DrawerShell>,
    );

    const copy = document.querySelector<HTMLElement>(
      ".wd-drawer-view[data-leave] .wd-index-scroll",
    );

    expect(copy).not.toBeNull();
    // Written before the copy was in the document, this would be 0 — the flash
    // of the top of the page the audit saw.
    expect(copy!.scrollTop).toBe(900);

    Element.prototype.animate = nativeAnimate;
  });

  it("closes into the Work capsule, leaving the clicked card alone", async () => {
    const card = placeCard();
    const before = card.outerHTML;

    await renderOpen(STUDY, <Study />);

    act(() => requestReaderClose());
    await waitFor(() => expect(mocks.back).toHaveBeenCalled());

    const panel = panelElement();
    const flight = mocks.animate.mock.calls
      .filter(([el]) => el === panel)
      .at(-1)!;

    expect(flight[1]).toMatchObject(flipFrom(CAPSULE, PANEL));
    expect(card.outerHTML).toBe(before);
  });

  it("scales and fades when nothing is left to land on", async () => {
    placeCard();
    await renderOpen(STUDY, <Study />);

    // Both the recorded card and the nav are gone (a route that took the
    // homepage away, or a direct load with no nav).
    document
      .querySelectorAll("[data-work-card], [data-nav-dock]")
      .forEach((el) => el.remove());

    act(() => requestReaderClose());
    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "closing"),
    );

    const panel = panelElement();
    const close = mocks.animate.mock.calls
      .filter(([el]) => el === panel)
      .at(-1)!;

    expect(close[1]).toEqual({ opacity: 0, scale: 0.95 });
  });

  it("fades the panel out in 120ms under reduced motion", async () => {
    placeCard();
    mocks.reduce = true;
    await renderOpen(STUDY, <Study />);

    act(() => requestReaderClose());
    await waitFor(() => expect(mocks.back).toHaveBeenCalled());

    const panel = panelElement();
    const close = mocks.animate.mock.calls
      .filter(([el]) => el === panel)
      .at(-1)!;

    expect(close[1]).toEqual({ opacity: 0 });
    expect(close[2]).toMatchObject({ duration: 0.12, ease: "easeOut" });
  });

  it("opens on the carousel's 900ms, from the Work capsule even when a card was clicked", () => {
    placeCard();
    mocks.animate.mockReturnValue({
      finished: new Promise(() => {}),
      complete: vi.fn(),
      stop: vi.fn(),
      cancel: vi.fn(),
    });

    renderDrawer(STUDY, <Study />);

    const panel = panelElement();
    expect(panel.style.transform).toMatch(
      new RegExp(
        `^translate\\(${CAPSULE.left}px, ${CAPSULE.top}px\\) scale\\(`,
      ),
    );

    const open = mocks.animate.mock.calls.filter(([el]) => el === panel);
    expect(open).toHaveLength(1);
    expect(open[0][1]).toEqual({ x: 0, y: 0, scaleX: 1, scaleY: 1 });
    expect(open[0][2]).toEqual({
      duration: CAROUSEL_OPEN_S,
      ease: CAROUSEL_EASE,
    });
  });

  it("releases a with-panel page with the flight, any other near its landing", () => {
    // pf-3x9.150: a case study and About enter on the panel's first frame.
    mocks.animate.mockReturnValue({
      finished: new Promise(() => {}),
      complete: vi.fn(),
      stop: vi.fn(),
      cancel: vi.fn(),
    });

    const study = renderDrawer(
      STUDY,
      <div className={ENTER_WITH_PANEL}>
        <Study />
      </div>,
    );
    expect(layerElement()).toHaveAttribute("data-phase", "opening");
    expect(layerElement()).toHaveAttribute("data-reveal", "on");
    study.unmount();

    renderDrawer(STUDY, <Study />);
    expect(layerElement()).toHaveAttribute("data-phase", "opening");
    expect(layerElement()).toHaveAttribute("data-reveal", "pending");
  });

  it("grows out of the nav's Work capsule when the index opens", async () => {
    mocks.animate.mockReturnValue({
      finished: new Promise(() => {}),
      complete: vi.fn(),
      stop: vi.fn(),
      cancel: vi.fn(),
    });

    renderDrawer("/work", <Index />);

    expect(panelElement().style.transform).toMatch(
      new RegExp(
        `^translate\\(${CAPSULE.left}px, ${CAPSULE.top}px\\) scale\\(`,
      ),
    );
  });

  it("opens resting on a direct load, with no morph at all", async () => {
    placeCard();

    renderDrawer(STUDY, <Study />, { resting: true });

    expect(layerElement()).toHaveAttribute("data-phase", "open");
    expect(layerElement()).toHaveAttribute("data-reveal", "on");
    expect(mocks.animate).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.entrancePlayed).toBe("true");
    expect(panelElement().style.transformOrigin).toBe("left top");
  });

  it("keeps the 120ms opacity fade for a direct load under reduced motion", async () => {
    mocks.reduce = true;

    render(
      <DrawerShell>
        <Index />
      </DrawerShell>,
    );

    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "open"),
    );

    const panel = panelElement();
    const fade = mocks.animate.mock.calls.filter(([el]) => el === panel);
    expect(fade.length).toBeLessThanOrEqual(1);

    if (fade.length === 1) {
      expect(fade[0][1]).toEqual({ opacity: 1 });
      expect(fade[0][2]).toMatchObject({ duration: 0.12, ease: "easeOut" });
    }
  });

  it("moves no panel under reduced motion", async () => {
    placeCard();
    mocks.reduce = true;

    renderDrawer(STUDY, <Study />);

    const panel = panelElement();
    const moves = mocks.animate.mock.calls.filter(
      ([el, target]) => el === panel && "x" in (target as object),
    );

    expect(moves).toHaveLength(0);
  });

  it("closes the whole drawer on Esc from the index", async () => {
    await renderOpen("/work");

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => expect(mocks.back).toHaveBeenCalledTimes(1));
    // The flight is over: the shell settled closed and released the page.
    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "closed"),
    );
    // Nothing is released while it is closed, so the next open enters again.
    expect(layerElement()).toHaveAttribute("data-reveal", "pending");
  });

  it("steps back to the index on Esc from a study", async () => {
    placeCard();
    await renderOpen(STUDY, <Study />);

    fireEvent.keyDown(window, { key: "Escape" });

    // This drawer opened on the study, so no index entry is behind it: the
    // step back pushes the index rather than closing.
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("/work", { scroll: false }),
    );
    expect(mocks.back).not.toHaveBeenCalled();
    expect(layerElement()).toHaveAttribute("data-phase", "open");
  });

  it("pushes the index when no index entry is behind the study", async () => {
    // Opened straight from a homepage card: there is no index to go back to.
    placeCard();
    await renderOpen(STUDY, <Study />);

    fireEvent.click(document.querySelector(".wd-expand-backdrop")!);

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("/work", { scroll: false }),
    );
    expect(mocks.back).not.toHaveBeenCalled();
    expect(layerElement()).toHaveAttribute("data-phase", "open");
  });

  it("steps back with Back when the index went first in the drawer", async () => {
    placeCard();
    const view = await renderOpen("/work");

    // The drawer opened on the index; the study was pushed on top of it.
    mocks.pathname = STUDY;
    window.history.replaceState({}, "", STUDY);
    view.rerender(
      <DrawerShell>
        <Study />
      </DrawerShell>,
    );

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => expect(mocks.back).toHaveBeenCalledTimes(1));
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("does not step back and close in one Esc burst", async () => {
    placeCard();
    const view = await renderOpen("/work");

    // The drawer opened on the index; the study was pushed on top of it.
    mocks.pathname = STUDY;
    window.history.replaceState(
      { workOverlay: true, workPrev: "index" },
      "",
      STUDY,
    );
    view.rerender(
      <DrawerShell>
        <Study />
      </DrawerShell>,
    );

    vi.useFakeTimers();

    // A burst of five presses is one step back, never five.
    for (let press = 0; press < 5; press += 1) {
      fireEvent.keyDown(window, { key: "Escape" });
    }

    expect(mocks.back).toHaveBeenCalledTimes(1);
    expect(mocks.push).not.toHaveBeenCalled();

    // The route lands on the index; the burst's tail must not close it.
    mocks.pathname = "/work";
    window.history.replaceState({}, "", "/work");
    view.rerender(
      <DrawerShell>
        <Index />
      </DrawerShell>,
    );
    fireEvent.keyDown(window, { key: "Escape" });

    expect(mocks.back).toHaveBeenCalledTimes(1);

    // A fresh press after the burst window closes the drawer normally.
    vi.advanceTimersByTime(400);
    fireEvent.keyDown(window, { key: "Escape" });
    await act(async () => {});

    // The close runs (through history depth, as this entry chain accumulated
    // one on the simulated step back).
    expect(
      mocks.go.mock.calls.length + mocks.back.mock.calls.length,
    ).toBeGreaterThan(1);
  });

  it("takes a burst of taps on the back link as one step back", async () => {
    const open = vi.fn((event: { preventDefault: () => void }) =>
      event.preventDefault(),
    );
    const IndexRow = () => (
      <>
        <Index />
        <a href="/work/linksys" onClick={open}>
          Row
        </a>
      </>
    );
    const shell = (page: ReactNode) => <DrawerShell>{page}</DrawerShell>;
    const land = (path: string) => {
      mocks.pathname = path;
      window.history.replaceState(
        path === STUDY ? { workOverlay: true, workPrev: "index" } : {},
        "",
        path,
      );
    };
    const row = () => screen.getByRole("link", { name: "Row" });
    const study = (
      <>
        <Study />
        <Breadcrumb title="Google AI Agents" titled />
      </>
    );

    placeCard();
    const view = await renderOpen("/work");
    land(STUDY);
    view.rerender(shell(study));

    // Back twice would leave the drawer: the second tap must not count.
    const t = eventTime() + 5000;
    const back = screen.getByRole("link", { name: "Back to Work" });
    for (let tap = 0; tap < 3; tap += 1) pressOn(back, { at: t + tap * 60 });
    expect(mocks.back).toHaveBeenCalledTimes(1);

    // The index lands with a row under the finger: the tail does not open it, at
    // any width; a key press does, and so does a tap once the burst is over.
    land("/work");
    view.rerender(shell(<IndexRow />));
    expect(pressOn(row(), { at: t + 300 }).click).toBe(false);
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(row(), { detail: 0 });
    expect(open).toHaveBeenCalledTimes(1);
    pressOn(row(), { at: t + 1000 });
    expect(open).toHaveBeenCalledTimes(2);

    // Esc and then a quick click is the visitor's own.
    land(STUDY);
    view.rerender(shell(study));
    fireEvent.keyDown(window, { key: "Escape" });
    land("/work");
    view.rerender(shell(<IndexRow />));
    pressOn(row(), { at: t + 1200 });
    expect(open).toHaveBeenCalledTimes(3);
  });

  it("does not step back on the second click of the double-click that opened it (pf-h2p.80)", async () => {
    const card = placeCard();
    const t = eventTime() + 60_000;

    pressOn(card, { at: t });
    await renderOpen(STUDY);
    // The card has gone; the scrim, or the page's own content, is there now.
    const scrim = document.querySelector(".wd-expand-backdrop")!;
    pressOn(scrim, { at: t + 220, detail: 2 });
    pressOn(scrim, { at: t + 400, detail: 3 });
    expect(mocks.back).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();

    // One deliberate press on it still steps back. On a phone too: a tap goes to
    // an element with a handler of its own, which React marks with `onclick`.
    expect((scrim as HTMLElement).onclick).not.toBeNull();
    pressOn(scrim, { at: t + 2000 });
    expect(mocks.back.mock.calls.length + mocks.push.mock.calls.length).toBe(1);
  });

  it("does not take a press on the rising panel for one on the scrim (pf-h2p.80)", async () => {
    placeCard();
    mocks.animate.mockReturnValue({
      finished: new Promise(() => {}),
      complete: vi.fn(),
      stop: vi.fn(),
      cancel: vi.fn(),
    });
    renderDrawer("/work", <Index />);
    expect(layerElement()).toHaveAttribute("data-phase", "opening");

    // The panel's content is inert until it is shown, so the browser gives the
    // press to the scrim behind it.
    const scrim = document.querySelector(".wd-expand-backdrop")!;
    const inside = {
      x: PANEL.left + PANEL.width / 2,
      y: PANEL.top + PANEL.height / 2,
    };
    let row: Element | null = null;
    // jsdom has no hit testing.
    document.elementFromPoint = () => row;
    pressOn(scrim, { at: eventTime() + 90_000, ...inside });
    expect(layerElement()).toHaveAttribute("data-phase", "opening");

    // What the visitor saw there gets it, also when the panel lands under the
    // press and the browser gives the click to the layer both ends share.
    row = screen.getByRole("link", { name: "Systems in motion" });
    const opened = vi.fn((event: Event) => event.preventDefault());
    row.addEventListener("click", opened);
    pressOn(scrim, { at: eventTime() + 91_000, ...inside });
    pressOn(scrim, {
      at: eventTime() + 93_000,
      ...inside,
      release: layerElement(),
    });
    Reflect.deleteProperty(document, "elementFromPoint");
    expect(opened).toHaveBeenCalledTimes(2);
    expect(layerElement()).toHaveAttribute("data-phase", "opening");

    // Beside the panel it is the scrim, and it interrupts the opening.
    pressOn(scrim, { at: eventTime() + 95_000, x: PANEL.width + 4 });
    expect(layerElement()).toHaveAttribute("data-phase", "closing");
  });

  it("keeps the back link alive when another study overtakes a step back", async () => {
    const page = (title: string) => (
      <>
        <Study />
        <Breadcrumb title={title} titled />
      </>
    );
    const tapBack = () =>
      fireEvent.click(screen.getByRole("link", { name: "Back to Work" }), {
        detail: 1,
      });

    placeCard();
    const view = await renderOpen(STUDY, page("Google AI Agents"));

    tapBack();
    tapBack();
    expect(mocks.push).toHaveBeenCalledTimes(1);

    // The index never lands: a next study, tapped meanwhile, does.
    mocks.pathname = "/work/linksys";
    window.history.replaceState({}, "", "/work/linksys");
    view.rerender(<DrawerShell>{page("Linksys")}</DrawerShell>);
    tapBack();
    expect(mocks.push).toHaveBeenCalledTimes(2);
  });

  it("traps Tab in the panel and the nav, then wraps", async () => {
    await renderOpen();

    document.getElementById("wd-drawer-title")!.focus();
    fireEvent.keyDown(document, { key: "Tab" });

    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "Systems in motion" }),
    );

    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "Home" }),
    );

    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(
      within(panelElement()).getByRole("link", { name: "Systems in motion" }),
    ).toBe(document.activeElement);
  });

  it("leaves Tab to a modal dialog over the drawer", async () => {
    await renderOpen();
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.setAttribute("open", "");
    dialog.tabIndex = -1;
    dialog.focus();

    // Not prevented: the browser moves on to the dialog's own controls.
    expect(fireEvent.keyDown(dialog, { key: "Tab" })).toBe(true);
    expect(document.activeElement).toBe(dialog);
    dialog.remove();
  });

  it("wraps from the checked segment of the theme toggle, whichever it is (pf-h2p.80)", async () => {
    await renderOpen();
    const dock = document.querySelector("[data-nav-dock]")!;
    dock.insertAdjacentHTML(
      "beforeend",
      `<div role="radiogroup">
        <button role="radio" tabindex="-1">Day</button>
        <button role="radio" tabindex="0">Night</button>
        <button role="radio" tabindex="-1">Auto</button>
      </div>`,
    );

    // Night is the last stop there is; Auto comes after it but takes no Tab.
    screen.getByRole("radio", { name: "Night" }).focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(
      screen.getByRole("link", { name: "Systems in motion" }),
    ).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(screen.getByRole("radio", { name: "Night" })).toHaveFocus();
  });

  it("inerts the homepage once the drawer has landed", async () => {
    await renderOpen();

    expect(document.querySelector("[data-home-root]")).toHaveAttribute("inert");
  });

  it("inerts the homepage root from the first frame of the open, not the landing (pf-3x9.127)", async () => {
    placeCard();
    mocks.animate.mockReturnValue({
      finished: new Promise(() => {}),
      complete: vi.fn(),
      stop: vi.fn(),
      cancel: vi.fn(),
    });

    renderDrawer(STUDY, <Study />);

    // Still flying: the drawer has not landed, the page behind is already out.
    expect(layerElement()).toHaveAttribute("data-phase", "opening");
    await waitFor(() =>
      expect(document.querySelector("[data-home-root]")).toHaveAttribute(
        "inert",
      ),
    );
  });

  it("inerts only the homepage root: never the drawer or the nav (pf-3x9.127)", async () => {
    const view = await renderOpen();
    const root = document.querySelector("[data-home-root]")!;
    const dock = document.querySelector("[data-nav-dock]")!;

    expect(root.parentElement).not.toBe(document.body);
    expect(root).toHaveAttribute("inert");
    expect(root.contains(layerElement())).toBe(false);
    expect(root.contains(dock)).toBe(false);
    expect(dock.closest("[inert]")).toBeNull();
    expect(layerElement().closest("[inert]")).toBeNull();

    view.unmount();
    expect(root).not.toHaveAttribute("inert");
  });

  it("holds ambient frames only while the drawer rests landed (pf-3x9.126)", async () => {
    const root = document.documentElement;

    await renderOpen();
    expect(root).toHaveAttribute("data-overlay-open", "true");
    expect(root).toHaveAttribute("data-home-covered");

    act(() => requestReaderClose());
    // The first frame of the close lifts the hold: the page animates under
    // the panel as it flies, never frozen while it moves.
    await waitFor(() => expect(root).not.toHaveAttribute("data-overlay-open"));
  });

  it.each([
    ["the nav's Work item, even after a card open", false, "Work"],
    ["the study's card when the Work item is off screen", true, "card"],
  ])("returns focus to %s", async (_name, hideWork, expected) => {
    placeCard();
    const view = await renderOpen(STUDY, <Study />);

    act(() => requestReaderClose());
    await waitFor(() => expect(mocks.back).toHaveBeenCalled());

    view.unmount();
    // Simulate the route's commit having hidden the old tree already.
    document.body.innerHTML = "";
    const work = placeDock().querySelector('a[aria-label="Work"]')!;
    if (hideWork) work.setAttribute("data-unrendered", "");
    const card = placeCard();

    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });

    expect(document.activeElement).toBe(expected === "card" ? card : work);
  });

  it.each([
    ["/play", "Play"],
    ["/about", "About"],
  ])(
    "returns focus to the nav's %s item after %s closes",
    async (path, label) => {
      const view = await renderOpen(path, <Study />);

      fireEvent.keyDown(window, { key: "Escape" });
      await waitFor(() => expect(mocks.back).toHaveBeenCalled());

      view.unmount();
      document.body.innerHTML = "";
      placeDock();

      await act(async () => {
        await new Promise((resolve) => requestAnimationFrame(resolve));
      });

      expect(document.activeElement).toBe(
        screen.getByRole("link", { name: label }),
      );
    },
  );

  it("returns focus to the nav's Work item after the index closes", async () => {
    const view = await renderOpen("/work");

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(mocks.back).toHaveBeenCalled());

    view.unmount();
    document.body.innerHTML = "";
    placeDock();

    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });

    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "Work" }),
    );
  });

  it.each([
    ["a pointer open closed by the backdrop", "pointer", "backdrop", false],
    ["a pointer open closed by Esc", "pointer", "esc", false],
    ["a keyboard open closed by Esc", "keyboard", "esc", true],
    ["a pointer open, Tab inside, then Esc", "pointer", "tab-esc", true],
    [
      "a keyboard open, then a click on the backdrop",
      "keyboard",
      "backdrop",
      false,
    ],
  ])(
    "returns focus with a ring only for keyboard navigation: %s",
    async (_, open, exit, keyboard) => {
      // How the drawer was opened, seen before the shell mounts.
      if (open === "keyboard") {
        fireEvent.keyDown(window, { key: "Enter" });
      } else {
        fireEvent.pointerDown(window);
      }

      const view = await renderOpen("/work");

      if (exit === "backdrop") {
        fireEvent.pointerDown(document.querySelector(".wd-expand-backdrop")!);
        fireEvent.click(document.querySelector(".wd-expand-backdrop")!);
      } else {
        if (exit === "tab-esc") fireEvent.keyDown(window, { key: "Tab" });
        fireEvent.keyDown(window, { key: "Escape" });
      }
      await waitFor(() => expect(mocks.back).toHaveBeenCalled());

      view.unmount();
      document.body.innerHTML = "";
      placeDock();
      const work = screen.getByRole("link", { name: "Work" });
      const focus = vi.spyOn(work, "focus");

      await act(async () => {
        await new Promise((resolve) => requestAnimationFrame(resolve));
      });

      expect(focus).toHaveBeenCalledWith({
        preventScroll: true,
        focusVisible: keyboard,
      });
    },
  );

  it("closes to the homepage entry after a chain of studies", async () => {
    placeCard();
    const view = await renderOpen("/work");

    // index -> A -> B: two pushes above the entry the drawer opened on.
    for (const route of [STUDY, "/work/klaris"]) {
      mocks.pathname = route;
      window.history.replaceState({ workOverlay: true }, "", route);
      view.rerender(
        <DrawerShell>
          <Study />
        </DrawerShell>,
      );
    }

    act(() => requestReaderClose());

    await waitFor(() => expect(mocks.go).toHaveBeenCalledWith(-3));
    expect(mocks.back).not.toHaveBeenCalled();
  });

  it("restores the entry's own depth on Back", async () => {
    placeCard();
    const view = await renderOpen("/work");

    for (const route of [STUDY, "/work/klaris"]) {
      mocks.pathname = route;
      window.history.replaceState({ workOverlay: true }, "", route);
      view.rerender(
        <DrawerShell>
          <Study />
        </DrawerShell>,
      );
    }

    // Back to a restored entry whose own depth is zero.
    window.history.replaceState(
      { workOverlay: true, workDepth: 0, workPrev: "index" },
      "",
      "/work/shapes-in-motion",
    );
    fireEvent.popState(window);
    mocks.pathname = "/work/shapes-in-motion";
    view.rerender(
      <DrawerShell>
        <Study />
      </DrawerShell>,
    );

    act(() => requestReaderClose());

    await waitFor(() => expect(mocks.back).toHaveBeenCalledTimes(1));
    expect(mocks.go).not.toHaveBeenCalled();
  });

  it("jumps an opening morph to its end on a resize", async () => {
    placeCard();
    const complete = vi.fn();
    mocks.animate.mockReturnValue({
      finished: new Promise(() => {}),
      complete,
      stop: vi.fn(),
      cancel: vi.fn(),
    });

    renderDrawer(STUDY, <Study />);

    expect(layerElement()).toHaveAttribute("data-phase", "opening");

    fireEvent(window, new Event("resize"));

    expect(complete).toHaveBeenCalled();
  });

  it("steps back to the index after Next project, not to the study behind it", async () => {
    placeCard();
    const view = await renderOpen("/work");

    // index -> A -> B: the entry behind B is A, not the index.
    for (const route of [STUDY, "/work/klaris"]) {
      mocks.pathname = route;
      window.history.replaceState({ workOverlay: true }, "", route);
      view.rerender(
        <DrawerShell>
          <Study />
        </DrawerShell>,
      );
    }

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("/work", { scroll: false }),
    );
    expect(mocks.back).not.toHaveBeenCalled();
  });

  /**
   * The router hides a route segment instead of unmounting it: React Activity
   * keeps the DOM and every bit of state, tears the effects down while the
   * segment is away, and runs them again when it is shown. That reuse is what
   * made a closed drawer come back shut, so the cache is part of the test.
   */
  type CacheControl = { setHidden: (hidden: boolean) => void };

  function CachedDrawer({
    children,
    control,
  }: {
    children: ReactNode;
    control: RefObject<CacheControl | null>;
  }) {
    const [hidden, setHidden] = useState(false);

    useImperativeHandle(control, () => ({ setHidden }), []);

    return (
      <Activity mode={hidden ? "hidden" : "visible"}>
        <DrawerShell>{children}</DrawerShell>
      </Activity>
    );
  }

  type CachedEntry = {
    view: ReturnType<typeof render>;
    control: RefObject<CacheControl | null>;
  };

  async function renderCached(
    pathname = "/work",
    children: ReactNode = <Index />,
  ): Promise<CachedEntry> {
    mocks.pathname = pathname;
    window.history.replaceState({ workOverlay: true }, "", pathname);

    const control = createRef<CacheControl>();
    const view = render(
      <CachedDrawer control={control}>{children}</CachedDrawer>,
    );

    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "open"),
    );

    return { view, control };
  }

  /** The route leaves `/work*`; the segment goes away with its state. */
  async function cacheDrawerAway(entry: CachedEntry) {
    window.history.replaceState({}, "", "/");
    act(() => entry.control.current?.setHidden(true));
    // The hide settles its rendered phase just after the commit.
    await act(async () => {});
  }

  /** The next entry renders the segment again, then shows it. */
  function showDrawerAgain(
    entry: CachedEntry,
    pathname = "/work",
    children: ReactNode = <Index />,
  ) {
    mocks.pathname = pathname;
    window.history.replaceState({}, "", pathname);
    entry.view.rerender(
      <CachedDrawer control={entry.control}>{children}</CachedDrawer>,
    );
    act(() => entry.control.current?.setHidden(false));
  }

  /** The panel's inline pose for a flight out of `origin`. CSSOM rounds it. */
  function poseFrom(origin: Box) {
    return flipFrom(origin, PANEL);
  }

  function readPose(panel: HTMLElement) {
    const match = panel.style.transform.match(
      /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\((-?[\d.]+), (-?[\d.]+)\)/,
    );

    expect(match).not.toBeNull();

    const [, x, y, scaleX, scaleY] = match!;

    return {
      x: Number(x),
      y: Number(y),
      scaleX: Number(scaleX),
      scaleY: Number(scaleY),
    };
  }

  /** Hold the reopen's flight so the pose it starts from can be read. */
  function holdOpenMorph() {
    mocks.animate.mockReturnValue({
      finished: new Promise(() => {}),
      complete: vi.fn(),
      stop: vi.fn(),
      cancel: vi.fn(),
    });
  }

  /**
   * A drawer that closed must not come back posed on its origin and invisible.
   * The reopen runs the ordinary open from this entry's own origin, and the
   * page lock comes back with it.
   */
  async function expectReopenedFrom(origin: Box) {
    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "opening"),
    );

    const panel = panelElement();
    const pose = poseFrom(origin);
    const observed = readPose(panel);

    expect(panel.style.opacity).toBe("");
    expect(observed.x).toBeCloseTo(pose.x, 3);
    expect(observed.y).toBeCloseTo(pose.y, 3);
    expect(observed.scaleX).toBeCloseTo(pose.scaleX, 5);
    expect(observed.scaleY).toBeCloseTo(pose.scaleY, 5);
    expect(document.body.style.overflow).toBe("hidden");
  }

  it("reopens from the nav after an Esc close, instead of coming back shut", async () => {
    const entry = await renderCached();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(mocks.back).toHaveBeenCalled());

    // The shell is shut: the flight is over, so it settled closed.
    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "closed"),
    );
    expect(panelElement().style.opacity).toBe("0");

    await cacheDrawerAway(entry);
    // The homepage is interactive again while the drawer is away.
    expect(document.body.style.overflow).toBe("");

    holdOpenMorph();
    showDrawerAgain(entry);

    await expectReopenedFrom(CAPSULE);
  });

  it("reopens after a backdrop close", async () => {
    const entry = await renderCached();

    fireEvent.click(document.querySelector(".wd-expand-backdrop")!);
    await waitFor(() => expect(mocks.back).toHaveBeenCalled());
    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "closed"),
    );

    await cacheDrawerAway(entry);
    holdOpenMorph();
    showDrawerAgain(entry);

    await expectReopenedFrom(CAPSULE);
  });

  it("reopens after the logo's close gesture", async () => {
    const entry = await renderCached();

    // The dock treats the logo as the reader's close: nav-dock.tsx hands
    // `a[href="/"]` to the registered reader close.
    act(() => requestReaderClose());
    await waitFor(() => expect(mocks.back).toHaveBeenCalled());
    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "closed"),
    );

    await cacheDrawerAway(entry);
    holdOpenMorph();
    showDrawerAgain(entry);

    await expectReopenedFrom(CAPSULE);
  });

  it("grows out of the capsule again on a new study entry", async () => {
    placeCard();
    const entry = await renderCached();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(mocks.back).toHaveBeenCalled());
    await cacheDrawerAway(entry);

    holdOpenMorph();
    showDrawerAgain(entry, STUDY, <Study />);

    await expectReopenedFrom(CAPSULE);
    // A new entry starts on its route's content, not on a copy of the old one.
    expect(document.querySelectorAll(".wd-drawer-view")).toHaveLength(1);
  });

  it("cancels a close that a reopen interrupts, and resumes from the panel's box", async () => {
    const view = await renderOpen(STUDY, <Study />);

    // Hold the close in flight.
    mocks.animate.mockReturnValue({
      finished: new Promise(() => {}),
      complete: vi.fn(),
      stop: vi.fn(),
      cancel: vi.fn(),
    });

    act(() => requestReaderClose());
    expect(layerElement()).toHaveAttribute("data-phase", "closing");

    // Mid-flight, the panel is a scaled box on screen, not its layout box.
    const panel = panelElement();
    Object.defineProperties(panel, {
      offsetLeft: { configurable: true, value: PANEL.left },
      offsetTop: { configurable: true, value: PANEL.top },
      offsetWidth: { configurable: true, value: PANEL.width },
      offsetHeight: { configurable: true, value: PANEL.height },
    });
    const mid: Box = { left: 300, top: 360, width: 600, height: 400 };
    panel.getBoundingClientRect = () => toDomRect(mid);

    // The visitor clicks nav Work before the flight lands: the new entry
    // arrives without the tree ever leaving `/work*`.
    act(() => onRouterTransitionStart("/work"));
    mocks.pathname = "/work";
    window.history.replaceState({}, "", "/work");
    view.rerender(
      <DrawerShell>
        <Index />
      </DrawerShell>,
    );

    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "opening"),
    );

    // It grows back from where it visually was, not from its layout box.
    expect(panel.style.opacity).toBe("");
    const pose = readPose(panel);
    expect(pose.x).toBeCloseTo(mid.left - PANEL.left, 3);
    expect(pose.y).toBeCloseTo(mid.top - PANEL.top, 3);
    expect(pose.scaleX).toBeCloseTo(mid.width / PANEL.width, 5);
    expect(pose.scaleY).toBeCloseTo(mid.height / PANEL.height, 5);

    // The stale close stops at its generation: it never latches the new entry
    // shut or navigates over it.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 380));
    });
    expect(mocks.back).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.go).not.toHaveBeenCalled();
  });

  it("freezes playing clips on their frame for the close, and never replays one that left the drawer when the next view opens (pf-3x9.79)", async () => {
    function Clips() {
      return (
        <div>
          <h1 id="wd-drawer-title" tabIndex={-1}>
            Systems in motion
          </h1>
          <video data-testid="playing" />
          <video data-testid="stopped" />
        </div>
      );
    }

    const view = await renderOpen(STUDY, <Clips />);
    const playing = view.getByTestId("playing") as HTMLVideoElement;
    const stopped = view.getByTestId("stopped") as HTMLVideoElement;

    // jsdom has no playback: a clip is whatever its `paused` and pause()/play()
    // say it is.
    for (const [clip, paused] of [
      [playing, false],
      [stopped, true],
    ] as const) {
      let isPaused = paused;
      Object.defineProperty(clip, "paused", { get: () => isPaused });
      clip.pause = vi.fn(() => {
        isPaused = true;
      });
      clip.play = vi.fn(() => {
        isPaused = false;

        return Promise.resolve();
      });
    }

    mocks.animate.mockReturnValue({
      finished: new Promise(() => {}),
      complete: vi.fn(),
      stop: vi.fn(),
      cancel: vi.fn(),
    });

    act(() => requestReaderClose());
    expect(layerElement()).toHaveAttribute("data-phase", "closing");

    // The playing clip holds its frame from the first closing frame; the one the
    // visitor had stopped is left alone.
    expect(playing.pause).toHaveBeenCalledTimes(1);
    expect(stopped.pause).not.toHaveBeenCalled();

    act(() => onRouterTransitionStart("/work"));
    mocks.pathname = "/work";
    window.history.replaceState({}, "", "/work");
    view.rerender(
      <DrawerShell>
        <Index />
      </DrawerShell>,
    );
    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "opening"),
    );

    // The interrupted close hands the clip back: it plays on, the other stays
    // stopped.
    // The study it belonged to is gone; replaying a detached clip would sound
    // its audio under whatever drawer opens next.
    expect(playing.play).not.toHaveBeenCalled();
    expect(stopped.play).not.toHaveBeenCalled();
  });

  it("reopens when a new entry lands after the close had finished", async () => {
    const view = await renderOpen(STUDY, <Study />);

    act(() => requestReaderClose());
    await waitFor(() => expect(mocks.back).toHaveBeenCalled());
    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "closed"),
    );

    holdOpenMorph();
    act(() => onRouterTransitionStart("/work"));
    mocks.pathname = "/work";
    window.history.replaceState({}, "", "/work");
    view.rerender(
      <DrawerShell>
        <Index />
      </DrawerShell>,
    );

    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "opening"),
    );

    // A finished close left no flight to resume, so it opens from this entry's
    // origin like any first open.
    const panel = panelElement();
    expect(panel.style.opacity).toBe("");
    expect(readPose(panel).scaleX).toBeCloseTo(CAPSULE.width / PANEL.width, 5);
    expect(mocks.back).toHaveBeenCalledTimes(1);
  });

  it("re-reads the pose from the DOM when a Back exit left the shell open but hidden", async () => {
    const entry = await renderCached();
    const panel = panelElement();

    // Back out: the ghost draws the exit and the router hides the live shell.
    // Hiding is a transition of its own: the shell is closed while it is away.
    await cacheDrawerAway(entry);
    expect(layerElement()).toHaveAttribute("data-phase", "closed");
    expect(document.body.style.overflow).toBe("");

    holdOpenMorph();
    showDrawerAgain(entry, "/work");

    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "opening"),
    );

    // Motion caches the transform values it last rendered, and the pose here
    // was written straight to the style: the flight has to detach that cache
    // and read the DOM, or it animates identity over identity and lands in a
    // frame with no visible motion.
    expect(mocks.releaseElement).toHaveBeenCalledWith(panel);
    expect(panel.style.opacity).toBe("");
    expect(readPose(panel).scaleX).toBeCloseTo(CAPSULE.width / PANEL.width, 5);
  });

  /**
   * A small seeded generator: the same storms every run, so a failure names the
   * sequence that broke.
   */
  function seeded(seed: number) {
    let state = seed;

    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = state;

      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * One storm run, with and without the browser's Navigation API (Back's exit
   * flight needs it). A tap is announced by the router either way, so the same
   * URL pushed again (Work clicked while already on /work) reads the same.
   */
  async function runStorm(withNavigation: boolean) {
    type NavListener = (event: {
      navigationType: string;
      canIntercept: boolean;
      destination: { url: string };
      intercept: (options: { handler: () => Promise<void> }) => void;
    }) => void;

    const navListeners = new Set<NavListener>();

    Object.defineProperty(window, "navigation", {
      configurable: true,
      value: withNavigation
        ? {
            addEventListener: (type: string, listener: NavListener) => {
              if (type === "navigate") navListeners.add(listener);
            },
            removeEventListener: (type: string, listener: NavListener) => {
              if (type === "navigate") navListeners.delete(listener);
            },
          }
        : undefined,
    });

    const fireNavigation = (pathname: string, navigationType = "push") => {
      for (const listener of [...navListeners]) {
        listener({
          navigationType,
          canIntercept: true,
          destination: { url: `${location.origin}${pathname}` },
          intercept: () => undefined,
        });
      }
    };

    const routes: Record<string, ReactNode> = {
      "/work": <Index />,
      [STUDY]: <Study />,
    };

    const entry = await renderCached("/work");
    const { view, control } = entry;

    // The storm is about ordering, not wall-clock time: run its flights and
    // deferred route changes on fake timers so 200 sequences stay quick.
    vi.useFakeTimers();

    // A flight that lands on the next tick, not in the same one: a click can
    // arrive while a close is still flying, and the browser would not have
    // navigated yet. Resolve on demand too, because stopping a flight finishes
    // it (as motion does).
    mocks.animate.mockImplementation(() => {
      let land!: () => void;
      const finished = new Promise<void>((resolve) => {
        land = resolve;
      });
      const timer = window.setTimeout(() => land(), 0);

      return {
        finished,
        cancel: () => undefined,
        complete: () => {
          window.clearTimeout(timer);
          land();
        },
        stop: () => {
          window.clearTimeout(timer);
          land();
        },
      };
    });

    let leaveTimer: number | null = null;
    const cancelLeave = () => {
      if (!leaveTimer) return;
      window.clearTimeout(leaveTimer);
      leaveTimer = null;
    };
    const leave = () => {
      if (window.location.pathname.startsWith("/work")) {
        window.history.replaceState({}, "", "/");
      }
      mocks.pathname = "/";
      act(() => control.current?.setHidden(true));
    };
    // The mocked router navigates a beat later, as the real one does; a push
    // into the drawer before it lands supersedes it (the storm's race).
    const scheduleLeave = () => {
      cancelLeave();
      leaveTimer = window.setTimeout(() => {
        leaveTimer = null;
        leave();
      }, 0);
    };

    mocks.back.mockImplementation(scheduleLeave);
    mocks.replace.mockImplementation(scheduleLeave);
    mocks.go.mockImplementation(scheduleLeave);

    /** The tree is really gone from the page (the router or our CSS hid it). */
    const offScreen = () => {
      const layer = document.querySelector<HTMLElement>(
        ".wd-expand-layer:not([data-exit-ghost])",
      );

      if (!layer) return true;
      if (getComputedStyle(layer).display === "none") return true;

      return getComputedStyle(layer).visibility === "hidden";
    };

    /** For the invariant: a settled closed shell counts as hidden. */
    const hidden = () => {
      const layer = document.querySelector<HTMLElement>(
        ".wd-expand-layer:not([data-exit-ghost])",
      );

      if (!layer) return true;
      if (getComputedStyle(layer).display === "none") return true;
      if (getComputedStyle(layer).visibility === "hidden") return true;

      return layer.dataset.phase === "closed";
    };

    const showTo = (path: string, node: ReactNode) => {
      // Showing an already-visible drawer is not an event in the app, and it
      // must not cancel a close's pending route: only a navigation does that.
      if (!offScreen()) return;

      cancelLeave();
      mocks.pathname = path;
      window.history.replaceState({}, "", path);
      view.rerender(<CachedDrawer control={control}>{node}</CachedDrawer>);
      act(() => control.current?.setHidden(false));
    };

    const pushTo = (path: string, node: ReactNode) => {
      // Next announces the navigation first, whatever comes of it.
      onRouterTransitionStart(path);
      cancelLeave();

      if (offScreen()) {
        showTo(path, node);
        return;
      }

      const same = path === window.location.pathname;
      mocks.pathname = path;
      if (!same) window.history.replaceState({}, "", path);
      view.rerender(<CachedDrawer control={control}>{node}</CachedDrawer>);

      if (withNavigation) fireNavigation(path);
    };

    const settle = async () => {
      // Flights land on a timer, their completions and the deferred phase
      // updates follow in microtasks: give the whole chain a few ticks.
      for (let tick = 0; tick < 3; tick += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(5);
        });
      }
    };

    const assertConsistent = (run: number) => {
      const layer = document.querySelector<HTMLElement>(
        ".wd-expand-layer:not([data-exit-ghost])",
      );
      const panel = document.querySelector<HTMLElement>(".wd-reader-panel");
      const overflow = document.body.style.overflow;
      const inert =
        document.querySelector("[data-home-root]")?.hasAttribute("inert") ??
        false;
      const copies = document.querySelectorAll(
        ".wd-drawer-view[data-leave]",
      ).length;
      const ghosts = document.querySelectorAll("[data-exit-ghost]").length;

      // Nothing a transition started may outlive it.
      expect({ run, copies, ghosts }).toEqual({ run, copies: 0, ghosts: 0 });

      if (hidden()) {
        // Gone from the screen: the page is the visitor's again.
        expect({ run, overflow, inert }).toEqual({
          run,
          overflow: "",
          inert: false,
        });
        return;
      }

      // Still on screen: a fully open drawer, never a phase left behind.
      expect({ run, phase: layer?.dataset.phase }).toEqual({
        run,
        phase: "open",
      });
      expect({ run, overflow, inert }).toEqual({
        run,
        overflow: "hidden",
        inert: true,
      });
      expect({ run, transform: panel?.style.transform ?? "" }).toEqual({
        run,
        transform: "",
      });
      expect(getComputedStyle(panel!).opacity).toBe("1");
    };

    const random = seeded(20261119);
    const gaps = [0, 0, 1, 2, 4, 8];
    const usable = [
      "esc",
      "backdrop",
      "work",
      "route",
      "back",
      "leave",
      "show",
    ];

    for (let run = 0; run < 200; run += 1) {
      showTo("/work", routes["/work"]);
      await settle();

      const steps = 2 + Math.floor(random() * 5);

      for (let step = 0; step < steps; step += 1) {
        const action = usable[Math.floor(random() * usable.length)];
        const gap = gaps[Math.floor(random() * gaps.length)];

        // Every step, its timer and its route signal run inside one act, so a
        // mocked router callback or a deferred re-entry lands inside it too.
        await act(async () => {
          if (gap > 0) {
            await vi.advanceTimersByTimeAsync(gap);
          }

          if (action === "esc" || action === "backdrop") {
            // A hidden tree has no listener and nothing to click: its effects
            // are unmounted, so gestures only exist on a visible drawer.
            if (offScreen()) return;

            if (action === "esc") {
              fireEvent.keyDown(window, { key: "Escape" });
            } else {
              fireEvent.click(document.querySelector(".wd-expand-backdrop")!);
            }
          } else if (action === "work") {
            // A Work click: the same URL, so only the navigation event says so.
            pushTo("/work", routes["/work"]);
          } else if (action === "route") {
            const path = random() < 0.5 ? "/work" : STUDY;
            pushTo(path, routes[path]);
          } else if (action === "back") {
            // The browser leaves /work*: the ghost flight, then the route goes.
            fireNavigation("/", "traverse");
            scheduleLeave();
          } else if (action === "leave") {
            scheduleLeave();
          } else {
            showTo("/work", routes["/work"]);
          }
        });

        if (gap === 0) {
          await act(async () => {});
        }
      }

      await settle();
      assertConsistent(run);
    }

    delete (window as { navigation?: unknown }).navigation;
  }

  it("settles consistently through 200 random open/close storms", async () => {
    await runStorm(true);
  }, 40_000);

  it("settles through the storms without the Navigation API", async () => {
    await runStorm(false);
  }, 40_000);

  it("settles closed and unlocked when the exit never lands, and a later click re-enters", async () => {
    const entry = await renderCached();
    vi.useFakeTimers();

    // The router takes the exit request and nothing leaves.
    mocks.back.mockImplementation(() => {});
    mocks.replace.mockImplementation(() => {});
    mocks.go.mockImplementation(() => {});

    fireEvent.keyDown(window, { key: "Escape" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    // The flight is over: the shell is closed, off the screen, the page free.
    expect(layerElement()).toHaveAttribute("data-phase", "closed");
    expect(document.body.style.overflow).toBe("");
    expect(document.querySelector("[data-home-root]")).not.toHaveAttribute(
      "inert",
    );

    // Nothing reopens it by itself, however long the route takes.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(layerElement()).toHaveAttribute("data-phase", "closed");
    expect(document.body.style.overflow).toBe("");

    // A real re-entry - the Work link - opens it again.
    await act(async () => {
      onRouterTransitionStart("/work");
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(layerElement()).toHaveAttribute("data-phase", "open");
    expect(panelElement().style.transform).toBe("");
    expect(document.body.style.overflow).toBe("hidden");
    expect(document.querySelector("[data-home-root]")).toHaveAttribute("inert");
    expect(entry.control.current).not.toBeNull();
  });

  it("stays closed while a slow exit lands, and never reopens by itself", async () => {
    const entry = await renderCached();
    vi.useFakeTimers();

    // The route leaves after three seconds, as a throttled exit does.
    const leave = () => {
      window.history.replaceState({}, "", "/");
      mocks.pathname = "/";
      act(() => entry.control.current?.setHidden(true));
    };
    mocks.back.mockImplementation(() => {
      window.setTimeout(leave, 3000);
    });
    mocks.replace.mockImplementation(() => {
      window.setTimeout(leave, 3000);
    });
    mocks.go.mockImplementation(() => {
      window.setTimeout(leave, 3000);
    });

    fireEvent.keyDown(window, { key: "Escape" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(layerElement()).toHaveAttribute("data-phase", "closed");

    // Past the old fallback window the shell is still closed, not open again.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(layerElement()).toHaveAttribute("data-phase", "closed");
    expect(document.body.style.overflow).toBe("");

    // The slow exit lands: the tree hides and the shell stays closed.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(layerElement()).toHaveAttribute("data-phase", "closed");
    expect(getComputedStyle(layerElement()).display).toBe("none");
    expect(document.body.style.overflow).toBe("");
  });
});

describe("a study closing to the homepage, sequenced", () => {
  function holdContentExit() {
    let end: () => void = () => undefined;
    const finished = new Promise<void>((resolve) => {
      end = resolve;
    });
    Object.defineProperty(Element.prototype, "getAnimations", {
      configurable: true,
      value: () => [
        {
          animationName: "wd-view-out",
          finished,
          cancel: () => undefined,
          finish: () => undefined,
        },
      ],
    });

    return end;
  }

  afterEach(() => {
    delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
  });

  it("holds the panel and the route while the content leaves, then flies", async () => {
    await renderOpen(STUDY, <Study />);
    holdContentExit();
    mocks.animate.mockClear();

    act(() => requestReaderClose());
    expect(layerElement()).toHaveAttribute("data-phase", "closing");
    expect(layerElement()).toHaveAttribute("data-exit", "content");

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mocks.animate.mock.calls.some(([el]) => el === panelElement())).toBe(
      false,
    );
    expect(mocks.back).not.toHaveBeenCalled();

    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-exit", "flight"),
    );
    expect(layerElement()).toHaveAttribute("data-exit", "flight");
    expect(mocks.animate.mock.calls.some(([el]) => el === panelElement())).toBe(
      true,
    );
  });

  it("cancels cleanly when a reopen lands during the content phase", async () => {
    const view = await renderOpen(STUDY, <Study />);
    holdContentExit();
    mocks.animate.mockClear();

    act(() => requestReaderClose());
    act(() => requestReaderClose());
    expect(layerElement()).toHaveAttribute("data-exit", "content");

    act(() => onRouterTransitionStart("/work"));
    mocks.pathname = "/work";
    window.history.replaceState({}, "", "/work");
    view.rerender(
      <DrawerShell>
        <Index />
      </DrawerShell>,
    );
    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-phase", "opening"),
    );

    expect(layerElement()).not.toHaveAttribute("data-exit");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(mocks.back).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});

describe("the index closing to the homepage, sequenced", () => {
  afterEach(() => {
    delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
  });

  it("fades its content first, then flies, like a study", async () => {
    await renderOpen("/work", <Index />);
    const finished = new Promise<void>(() => undefined);
    Object.defineProperty(Element.prototype, "getAnimations", {
      configurable: true,
      value: () => [
        {
          animationName: "wd-view-out",
          finished,
          cancel: () => undefined,
          finish: () => undefined,
        },
      ],
    });
    mocks.animate.mockClear();

    act(() => requestReaderClose());
    expect(layerElement()).toHaveAttribute("data-view", "index");
    expect(layerElement()).toHaveAttribute("data-exit", "content");
    expect(mocks.animate.mock.calls.some(([el]) => el === panelElement())).toBe(
      false,
    );

    await waitFor(() =>
      expect(layerElement()).toHaveAttribute("data-exit", "flight"),
    );
    expect(layerElement()).toHaveAttribute("data-exit", "flight");
    expect(mocks.animate.mock.calls.some(([el]) => el === panelElement())).toBe(
      true,
    );
  });

  it("keeps the plain opacity close in reduced motion", async () => {
    mocks.reduce = true;
    await renderOpen("/work", <Index />);

    act(() => requestReaderClose());
    expect(layerElement()).not.toHaveAttribute("data-exit");
  });
});

describe("a study closing to the homepage", () => {
  it("plays the exit while the panel flies, for a study and the index", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "work", "drawer-shell.css"),
      "utf8",
    );

    // Same keyframes, duration and curve as the study -> index exit.
    expect(css).toMatch(
      /\.wd-expand-layer\[data-exit\] \.wd-drawer-view:not\(\[data-leave\]\) \{\s*animation: wd-view-out var\(--duration-short-4\) var\(--ease-accelerate\)\s*var\(--wd-exit-delay, 0ms\) both;/,
    );
    // The 260ms opacity transition is only for a close with no exit stage
    // (reduced motion): as the underlying value it would hide the content at
    // t=0, so the index's rule steps aside once data-exit is set.
    expect(css).toMatch(
      /\[data-phase="closing"\]\[data-view="index"\]:not\(\[data-exit\]\)\s*\.wd-drawer-view \{\s*animation: none;/,
    );
  });
});
