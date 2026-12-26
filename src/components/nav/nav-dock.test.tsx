import {
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { homeFramesCss } from "@/lib/home-frames";
import { mq } from "@/lib/breakpoints";
import { setDestination } from "@/lib/nav-destination";
import { NavDock } from "./nav-dock";
import type { DockAnimate } from "./nav-flight";
import {
  hasReaderClose,
  moveNav,
  registerDockAnimate,
  registerReaderClose,
  requestReaderClose,
} from "./nav-flight";

const mocks = vi.hoisted(() => ({
  animate: vi.fn(),
  pathname: "/",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
}));

function animation() {
  return {
    finished: Promise.resolve(),
    stop: vi.fn(),
    complete: vi.fn(),
  };
}

beforeEach(() => {
  mocks.pathname = "/";
  mocks.animate.mockReset();
  mocks.animate.mockImplementation(animation);
  window.history.replaceState({}, "", "/");
  // The reader lends the dock motion's animate; the dock itself does not
  // bundle it (that is what keeps motion out of the home route's first load).
  registerDockAnimate(mocks.animate as unknown as DockAnimate);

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

afterEach(() => {
  registerReaderClose(null);
  setDestination("/");
  window.history.replaceState({}, "", "/");
  vi.unstubAllGlobals();
  // Unmount first: the slingshot portals into body, which the wipe below removes.
  cleanup();
  document.body.innerHTML = "";
});

function renderDock() {
  return render(
    <ThemeProvider>
      <NavDock />
    </ThemeProvider>,
  );
}

function dock() {
  return document.querySelector<HTMLElement>("[data-nav-dock]")!;
}

describe("NavDock", () => {
  it("stays out of the dev route", () => {
    mocks.pathname = "/dev/example";
    renderDock();

    expect(document.querySelector("[data-nav-dock]")).toBeNull();
  });

  it("renders the homepage nav exactly once, at rest over the home slot", () => {
    renderDock();

    expect(screen.getAllByRole("navigation", { name: "Primary" })).toHaveLength(
      1,
    );
    expect(dock()).toHaveAttribute("data-nav-state", "home");
  });

  it("starts in the drawer position on a direct load of a study", () => {
    mocks.pathname = "/work/ai-agents-google";
    renderDock();

    expect(dock()).toHaveAttribute("data-nav-state", "reader");
  });

  it("keeps the same element through a move into the reader", async () => {
    renderDock();
    const nav = screen.getByRole("navigation", { name: "Primary" });

    await act(() => moveNav("reader", "flip"));

    expect(screen.getByRole("navigation", { name: "Primary" })).toBe(nav);
    expect(dock()).toHaveAttribute("data-nav-state", "reader");
  });

  it("does not move on a study-to-study open", async () => {
    mocks.pathname = "/work/ai-agents-google";
    renderDock();
    mocks.animate.mockClear();

    await act(() => moveNav("reader", "flip"));

    expect(mocks.animate).not.toHaveBeenCalled();
  });

  it("marks the nav as leaving before the home flight and clears it after", async () => {
    mocks.pathname = "/work";
    renderDock();

    let resolveFlight!: () => void;
    const finished = new Promise<void>((resolve) => {
      resolveFlight = resolve;
    });

    mocks.animate.mockImplementationOnce(() => ({
      finished,
      stop: vi.fn(),
      complete: vi.fn(),
    }));

    let move!: Promise<void>;

    act(() => {
      move = moveNav("home", "flip");
    });

    expect(dock()).toHaveAttribute("data-nav-leaving", "true");

    await act(async () => {
      resolveFlight();
      await move;
    });

    expect(dock()).not.toHaveAttribute("data-nav-leaving");
  });

  it("takes its new place with no flight when no reader has lent motion", async () => {
    // Home-only documents never load the reader, so motion is never there.
    // There is also no drawer to fly into: the dock just takes the position.
    registerDockAnimate(null);
    renderDock();

    await act(() => moveNav("reader", "flip"));

    expect(mocks.animate).not.toHaveBeenCalled();
    expect(dock()).toHaveAttribute("data-nav-state", "reader");
  });

  it("closes the whole drawer when the logo is clicked in it", () => {
    mocks.pathname = "/work/ai-agents-google";
    renderDock();
    const close = vi.fn();
    registerReaderClose(close);

    const logo = screen.getByRole("link", { name: "Home" });
    const click = createEvent.click(logo);
    fireEvent(logo, click);

    expect(click.defaultPrevented).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("closes the drawer from the other sections too", () => {
    mocks.pathname = "/play";
    renderDock();
    const close = vi.fn();
    registerReaderClose(close);

    const logo = screen.getByRole("link", { name: "Home" });
    const click = createEvent.click(logo);
    fireEvent(logo, click);

    expect(click.defaultPrevented).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("keeps the logo a no-op on the homepage", () => {
    // "/" is the page already on screen: the click must not add a history entry
    // or scroll the page to the top.
    renderDock();
    const close = vi.fn();
    registerReaderClose(close);

    const logo = screen.getByRole("link", { name: "Home" });
    const click = createEvent.click(logo);
    fireEvent(logo, click);

    expect(click.defaultPrevented).toBe(true);
    expect(close).not.toHaveBeenCalled();
  });

  it("gives the logo to the router on the homepage while another page is on its way (pf-h2p.42)", () => {
    // Work was tapped and has not landed: the URL still reads "/", but Home is
    // the later tap, and only a navigation can take Work back.
    renderDock();
    setDestination("/work");

    const logo = screen.getByRole("link", { name: "Home" });
    const click = createEvent.click(logo);
    fireEvent(logo, click);

    expect(click.defaultPrevented).toBe(false);
  });

  it("joins the running close on a second Home tap, after the nav has flown home (pf-h2p.42)", async () => {
    mocks.pathname = "/about";
    renderDock();
    const close = vi.fn();
    registerReaderClose(close);
    await act(async () => {
      await moveNav("home", "flip");
    });
    expect(dock().dataset.navState).toBe("home");

    const logo = screen.getByRole("link", { name: "Home" });
    const click = createEvent.click(logo);
    fireEvent(logo, click);

    // A plain link would commit "/" at once and cut the panel mid-flight.
    expect(click.defaultPrevented).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("leaves the logo to the router away from home", () => {
    mocks.pathname = "/privacy";
    renderDock();
    const close = vi.fn();
    registerReaderClose(close);

    const logo = screen.getByRole("link", { name: "Home" });
    const click = createEvent.click(logo);
    fireEvent(logo, click);

    expect(click.defaultPrevented).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });

  it("leaves Work to the router, so it steps the drawer back to the index", () => {
    // Work is the drawer's own section: on a study it is the way back to the
    // index, and on the index it is the page already on screen. Neither is a
    // close.
    mocks.pathname = "/work/ai-agents-google";
    renderDock();
    const close = vi.fn();
    registerReaderClose(close);

    const link = screen.getByRole("link", { name: "Work" });
    const click = createEvent.click(link);
    fireEvent(link, click);

    expect(click.defaultPrevented).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });

  it("leaves a modified click and a direct load to the browser", () => {
    mocks.pathname = "/work/ai-agents-google";
    renderDock();

    const link = screen.getByRole("link", { name: "Work" });
    const modified = createEvent.click(link, { metaKey: true });
    fireEvent(link, modified);

    expect(modified.defaultPrevented).toBe(false);
    expect(hasReaderClose()).toBe(false);

    const plain = createEvent.click(link);
    fireEvent(link, plain);

    expect(plain.defaultPrevented).toBe(false);
  });

  it("puts the nav back home when the route leaves the reader", async () => {
    mocks.pathname = "/work/ai-agents-google";
    const view = renderDock();
    expect(dock()).toHaveAttribute("data-nav-state", "reader");

    mocks.pathname = "/";
    view.rerender(
      <ThemeProvider>
        <NavDock />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(dock()).toHaveAttribute("data-nav-state", "home"),
    );
  });

  it("puts the nav back in the drawer when the route enters a reader", async () => {
    // Browser Forward into a study entry restores the reader without running
    // the open morph, so nothing else moves the dock into the drawer.
    const view = renderDock();
    expect(dock()).toHaveAttribute("data-nav-state", "home");

    mocks.pathname = "/work/ai-agents-google";
    view.rerender(
      <ThemeProvider>
        <NavDock />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(dock()).toHaveAttribute("data-nav-state", "reader"),
    );
  });

  it("flies on the timing the drawer hands it", async () => {
    // The drawer owns its motion (useMorph) and hands the same curve and
    // duration to the nav, so the two cannot drift apart.
    const render_ = renderDock();
    const timing = {
      duration: 0.9,
      ease: [0.25, 0.8, 0.25, 1] as [number, number, number, number],
    };

    await act(() => moveNav("reader", "flip", timing));

    expect(mocks.animate.mock.calls.at(-1)?.[2]).toEqual(timing);
    render_.unmount();
  });

  it("keeps the pinned timing for a flight no drawer drives", async () => {
    // A Forward restore into a reader moves the dock with no panel behind it.
    const render_ = renderDock();

    await act(() => moveNav("reader", "flip"));

    expect(mocks.animate.mock.calls.at(-1)?.[2]).toEqual({
      duration: 0.48,
      ease: [0.32, 0.72, 0, 1],
    });
    render_.unmount();
  });

  it("carries the home position into the drawer in the dock's zoomed space", async () => {
    const view = renderDock();
    const el = dock();
    const home = {
      top: 741.531,
      left: 228.703,
      width: 1078.563,
      height: 60.75,
    };
    const reader = {
      top: 44,
      left: 228.703,
      width: 1078.563,
      height: 60.75,
    };

    // Both states are the xl dock scaled by --fit: the visual boxes have the
    // same size, and their measured px must be divided back into the zoomed
    // coordinate space before the flight writes the transform.
    Object.defineProperty(el, "offsetWidth", {
      configurable: true,
      value: 1136,
    });
    el.getBoundingClientRect = () => {
      const box = el.dataset.navState === "reader" ? reader : home;
      return {
        ...box,
        right: box.left + box.width,
        bottom: box.top + box.height,
        x: box.left,
        y: box.top,
        toJSON: () => ({}),
      } as DOMRect;
    };

    await act(() => moveNav("reader", "flip"));

    const frames = mocks.animate.mock.calls.at(-1)?.[1] as {
      transform: string[];
    };
    expect(frames.transform[0]).toMatch(
      /translate\(0px, 734(?:\.\d+)?px\) scale\(1\)/,
    );
    expect(frames.transform[1]).toBe("translate(0px, 0px) scale(1)");
    // Nothing is left transformed at rest.
    expect(el.style.transform).toBe("");
    expect(el.style.transformOrigin).toBe("");
    view.unmount();
  });

  it("scales the home dock with the frame, in the frame's own space", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "nav", "nav-dock.css"),
      "utf8",
    );

    // The reader dock is fit-scaled with `scale`, never `zoom` (pf-3x9.115.12):
    // the one rule lives in globals.css and the box is laid out for it here.
    expect(css).not.toMatch(/zoom:\s*var\(--fit\)/);
    const globals = readFileSync(
      join(process.cwd(), "src", "app", "globals.css"),
      "utf8",
    );
    expect(globals).toMatch(
      /\.wd-nav-dock\[data-nav-state="reader"\]\s*\{[^}]*scale:\s*var\(--fit\);[^}]*transform-origin:\s*var\(--fit-origin,\s*0 0\);/,
    );
    expect(css).toMatch(/--fit-origin:\s*50% 0;/);
    // Width and left of the reader dock are the shared --wd-nav-w (the same token
    // that sizes the content column; nav-gutter.test.ts), centred (pf-3x9.121).
    expect(css).toMatch(
      /width:\s*var\(--wd-nav-w\);\s*left:\s*calc\(50% - var\(--wd-nav-w\) \/ 2\)/,
    );
    // The home slot is generated per frame (home-frames.test.ts): 50dvh is not
    // zoomed, so each frame's top divides it back into frame px.
    const frames = homeFramesCss();
    expect(frames).toMatch(/50dvh \/ var\(--home-fit\)/);
    expect(frames).toMatch(/calc\(50% - 568px\)/);
  });

  it("hangs the phase row on one shared gap in both docks", () => {
    const read = (...parts: string[]) =>
      readFileSync(join(process.cwd(), ...parts), "utf8");
    const globals = read("src", "app", "globals.css");
    const dockCss = read("src", "components", "nav", "nav-dock.css");
    const toggleCss = read("src", "components", "theme", "theme-toggle.css");

    // One token, read once.
    expect(globals.match(/--wd-phase-row-gap:/g)).toHaveLength(1);
    expect(globals).toMatch(/--wd-phase-row-gap:\s*4px;/);

    // Home: the row hangs above the toggle by that token.
    expect(toggleCss).toMatch(
      /\.phase-row \{[\s\S]*?margin-bottom: var\(--wd-phase-row-gap\);/,
    );

    // Reader: the row hangs below the toggle by the same token, with no
    // drawer-only pixel gap.
    const readerRow = dockCss.match(
      /\.wd-nav-dock\[data-nav-state="reader"\] \.phase-row \{[^}]*\}/,
    )?.[0];

    expect(readerRow).toMatch(
      /top: calc\(100% \+ var\(--wd-phase-row-gap\)\);/,
    );
    expect(readerRow).not.toMatch(/\+ 24px/);
  });

  it("points each track's labels away from the other track", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "nav", "nav-dock.css"),
      "utf8",
    );
    const rule = (pattern: RegExp) => css.match(pattern)?.[0];

    // Reader: the row hangs below the toggle, so the toggle's own labels go
    // above it...
    expect(
      rule(
        /\.wd-nav-dock\[data-nav-state="reader"\]\s+\[data-mode-track\]\s+\.segment-tooltip \{[^}]*\}/,
      ),
    ).toMatch(/bottom: calc\(100% \+ 8px\)/);

    // ...and the row's labels go below, away from the toggle.
    expect(
      rule(
        /\.wd-nav-dock\[data-nav-state="reader"\] \.phase-row \.segment-tooltip \{[^}]*\}/,
      ),
    ).toMatch(/top: calc\(100% \+ 8px\)/);

    // Nav at the bottom (home, every phone page): the row is above the toggle,
    // so the toggle's labels go below it.
    expect(
      rule(/\n\.wd-nav-dock \[data-mode-track\] \.segment-tooltip \{[^}]*\}/),
    ).toMatch(/top: calc\(100% \+ 8px\)/);
  });

  it("puts the phone dock in one place whatever its state", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "components", "nav", "nav-dock.css"),
      "utf8",
    );
    const flat = css.replace(/\s+/g, " ");
    // The CSS conditions are breakpoints.ts's, verbatim.
    expect(flat).toContain(`@media ${mq.phoneNav} {`);
    expect(flat).toContain(`@media ${mq.topNav} {`);
    // One rule for both states: home and reader cannot drift apart.
    const phone = flat.match(
      /html body \.wd-nav-dock\[data-nav-state\] \{[^}]*\}/,
    )?.[0];
    expect(phone).toMatch(/position: fixed;/);
    expect(phone).toMatch(/left: var\(--home-dock-left\);/);
    expect(phone).toMatch(/width: var\(--home-dock-width\);/);
  });

  it("fades the phone dock under an open lightbox, on the scrim's clock", () => {
    const read = (...parts: string[]) =>
      readFileSync(join(process.cwd(), "src", "components", ...parts), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\s+/g, " ");
    const nav = read("nav", "nav-dock.css");
    const box = read("work", "media-zoom.css");

    // Off the dialog's own state: no script has to bring the bar back.
    const open = nav.match(
      /:root:has\(\.wd-lightbox\[data-status="open"\]\) :is\( \.wd-nav-dock,[^{]*\{[^}]*\}/,
    )!;
    expect(open[0]).toMatch(/opacity: 0;/);
    expect(open[0]).not.toMatch(/translate|display|height|bottom/);
    // Only where the nav is the dock at the foot of the screen.
    const phone = nav.indexOf(`@media ${mq.phoneNav} {`);
    const next = nav.indexOf("@media (orientation: landscape)", phone + 1);
    expect(open.index).toBeGreaterThan(phone);
    expect(open.index).toBeLessThan(next);

    const scrim = (status: string) =>
      box.match(
        new RegExp(
          `\\[data-status="${status}"\\]::backdrop \\{[^}]*transition-duration: var\\((--duration-[a-z]+-\\d)\\)`,
        ),
      )![1];
    expect(open[0]).toContain(
      `opacity var(${scrim("open")}) var(--ease-default)`,
    );
    expect(nav).toContain(
      `{ --nav-fade: opacity var(${scrim("close")}) var(--ease-default); transition: var(--nav-fade); }`,
    );
    // On its side the bar also slides (auto-hide): the two share one list, and
    // nothing here may outweigh it (the build makes an :is() of a :has() list).
    expect(nav).toContain(
      '.wd-nav-dock, .head-sling-clone, :where(.head-sling-layer:has([data-away="true"])) {',
    );
    expect(nav).toMatch(/transition: translate [^;]*, var\(--nav-fade\);/);
  });

  it("changes state on a phone without moving or fading the nav", async () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query: string) =>
        ({
          matches: query === mq.phoneNav,
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    const view = renderDock();
    const el = dock();

    for (const [state, mode] of [
      ["reader", "flip"],
      ["home", "fade"],
      ["reader", "fade"],
    ] as const) {
      await act(async () => void (await moveNav(state, mode)));
      expect(el).toHaveAttribute("data-nav-state", state);
      expect(el.style.transform).toBe("");
      expect(el.style.opacity).toBe("");
    }
    expect(mocks.animate).not.toHaveBeenCalled();
    view.unmount();
  });

  it("measures the nav-to-content gap from one token", () => {
    const read = (...parts: string[]) =>
      readFileSync(join(process.cwd(), ...parts), "utf8");
    const globals = read("src", "app", "globals.css");
    const readerCss = read("src", "components", "work", "reader.css");
    const indexCss = read("src", "components", "work", "work-index.css");

    expect(globals.match(/--wd-nav-content-gap:/g)).toHaveLength(2);
    expect(globals).toMatch(/--wd-nav-content-gap: 24px;/);
    expect(globals).toMatch(/--wd-nav-content-gap: 32px;/);

    // Pages read the nav's room, never its geometry (pf-h2p.36).
    expect(globals).toMatch(
      /--nav-top-space: calc\(var\(--nav-top-clear\) \+ var\(--wd-nav-content-gap\)\);/,
    );
    for (const css of [readerCss, indexCss]) {
      expect(css).toMatch(/padding: var\(--nav-top-space\)/);
      expect(css).toMatch(/var\(--nav-bottom-space\)/);
      expect(css).toMatch(/scroll-padding-bottom: var\(--nav-bottom-space\)/);
      expect(css).not.toMatch(/--wd-nav-(inset|height|content-gap)/);
    }
  });

  it("scales the Day row out of the corner nearest the toggle", () => {
    const read = (...parts: string[]) =>
      readFileSync(join(process.cwd(), ...parts), "utf8");
    const dockCss = read("src", "components", "nav", "nav-dock.css");
    const toggleCss = read("src", "components", "theme", "theme-toggle.css");

    // Home: the row is above the toggle, so it grows from its bottom corner.
    expect(toggleCss).toMatch(/transform-origin: bottom right;/);

    // Reader: the row hangs below, keyed off the same attribute that flips it,
    // so it grows from the top corner instead.
    const readerRow = dockCss.match(
      /\.wd-nav-dock\[data-nav-state="reader"\] \.phase-row \{[^}]*\}/,
    )?.[0];

    expect(readerRow).toMatch(/transform-origin: top right;/);
  });

  it("reaches the overlay's close from anywhere in the app", () => {
    const close = vi.fn();
    registerReaderClose(close);

    expect(hasReaderClose()).toBe(true);
    requestReaderClose();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("hands the close back to the reader below when the overlay lets go", () => {
    const page = vi.fn();
    const overlay = vi.fn();
    const offPage = registerReaderClose(page);
    const offOverlay = registerReaderClose(overlay);

    requestReaderClose();
    expect(overlay).toHaveBeenCalledTimes(1);

    offOverlay();
    requestReaderClose();
    expect(page).toHaveBeenCalledTimes(1);

    offPage();
    expect(hasReaderClose()).toBe(false);
  });
});
