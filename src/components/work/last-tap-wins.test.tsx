import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  registerNavDock,
  requestReaderClose,
} from "@/components/nav/nav-flight";
import { onRouterTransitionStart } from "@/instrumentation-client";
import { getDestination, setDestination } from "@/lib/nav-destination";
import { DrawerShell } from "./drawer-shell";
import { DRAWER_TITLE_ID } from "./drawer-title";

/**
 * The last navigation asked for wins, whatever the drawer is doing (pf-h2p.42).
 *
 * The router here is a stand-in with Next's own order of events: a tap is
 * announced at once (`onRouterTransitionStart`), a later navigation discards the
 * one still pending, and the route lands when the test says so.
 */
const mocks = vi.hoisted(() => ({
  pathname: "/about",
  pending: null as string | null,
  landFlight: (() => undefined) as () => void,
  flights: [] as unknown[],
  reduce: false,
  replace: vi.fn(),
  push: vi.fn(),
  back: vi.fn(),
}));

vi.mock("motion/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("motion/react")>();

  return {
    ...actual,
    releaseElement: vi.fn(),
    useReducedMotion: () => mocks.reduce,
    // One flight at a time matters here: the last one started.
    animate: (_: unknown, keyframes: unknown) => {
      mocks.flights.push(keyframes);
      const finished = new Promise<void>((resolve) => {
        mocks.landFlight = resolve;
      });

      return {
        finished,
        stop: vi.fn(),
        cancel: vi.fn(),
        complete: vi.fn(),
      };
    },
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({
    replace: mocks.replace,
    push: mocks.push,
    back: mocks.back,
  }),
}));

function navigate(path: string) {
  onRouterTransitionStart(path);
  mocks.pending = path;
}

const shell = () => (
  <DrawerShell resting>
    <h1 id={DRAWER_TITLE_ID} tabIndex={-1}>
      {mocks.pathname}
    </h1>
  </DrawerShell>
);

let view: ReturnType<typeof render>;

function open(pathname: string) {
  mocks.pathname = pathname;
  window.history.replaceState({}, "", pathname);
  view = render(shell());
}

const phase = () =>
  document.querySelector<HTMLElement>(".wd-expand-layer")!.dataset.phase;
/** On its way back or back: with no box to fly from (jsdom), an open is instant. */
const BACK = /^open(ing)?$/;
const fadesIn = (keyframes: unknown) =>
  [(keyframes as { opacity?: unknown }).opacity].flat().at(-1) === 1;
const tapHome = () => act(() => requestReaderClose());
const tap = (path: string) => act(async () => navigate(path));

/** The pending route commits, unless a later navigation took its place. */
async function land() {
  const path = mocks.pending;
  mocks.pending = null;
  if (path === null) return;

  await act(async () => {
    mocks.pathname = path;
    window.history.replaceState({}, "", path);
    view.rerender(shell());
  });
}

/** The close's own flight ends (capped by a timer when nothing lands it). */
async function endFlight() {
  await act(async () => {
    mocks.landFlight();
    await vi.advanceTimersByTimeAsync(700);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  setDestination("/");
  mocks.pending = null;
  mocks.reduce = false;
  mocks.replace.mockReset().mockImplementation(navigate);
  mocks.push.mockReset().mockImplementation(navigate);
  mocks.back.mockReset();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

afterEach(() => {
  view.unmount();
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (window as { navigation?: unknown }).navigation;
  window.history.replaceState({}, "", "/");
});

describe("the last tap wins while the drawer closes", () => {
  it("a close with nothing after it still leaves for home, once", async () => {
    open("/about");
    tapHome();
    expect(phase()).toBe("closing");
    await endFlight();

    expect(mocks.replace).toHaveBeenCalledTimes(1);
    expect(mocks.replace.mock.calls[0][0]).toBe("/");
    expect(mocks.pending).toBe("/");
  });

  it("a page tapped during the close is not thrown away when the close lands first", async () => {
    open("/about");
    tapHome();
    await tap("/work");
    await endFlight();

    // The bug: `replace("/")` here discarded the pending /work.
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.pending).toBe("/work");
    expect(phase()).toBe("closed");

    await land();
    expect(phase()).toMatch(BACK);
  });

  it("a page that lands mid-close turns the drawer round", async () => {
    open("/about");
    tapHome();
    await tap("/work");
    await land();
    expect(phase()).toMatch(BACK);

    await endFlight();
    expect(phase()).toBe("open");
    expect(mocks.replace).not.toHaveBeenCalled();

    // The page it turned round for owns the dialog: named, focused, reachable.
    const title = document.getElementById(DRAWER_TITLE_ID)!;
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(title.textContent).toBe("/work");
    expect(dialog.getAttribute("aria-labelledby")).toBe(DRAWER_TITLE_ID);
    expect(document.activeElement).toBe(title);
    expect(title.closest("[inert]")).toBeNull();
  });

  it("Home tapped again after that page takes the drawer home, though the page lands", async () => {
    open("/about");
    tapHome();
    await tap("/work");
    tapHome();
    await land();
    // The page is under the panel, out of sight, and the close goes on.
    expect(phase()).toBe("closing");
    expect(document.querySelector("[data-late]")).not.toBeNull();

    await endFlight();
    expect(mocks.pending).toBe("/");
  });

  it("Work, then Home before Work lands, ends at home", async () => {
    open("/about");
    await tap("/work");
    tapHome();
    await land();
    expect(phase()).toBe("closing");
    await endFlight();

    expect(mocks.pending).toBe("/");
  });

  it("Home still wins after the close has landed with a slow page on its way", async () => {
    open("/about");
    tapHome();
    await tap("/work");
    await endFlight();
    expect(mocks.pending).toBe("/work");

    tapHome();
    expect(mocks.pending).toBe("/");
  });

  it("the last of three quick taps wins", async () => {
    open("/about");
    tapHome();
    await tap("/work");
    await tap("/about");
    await tap("/play");
    await endFlight();
    expect(mocks.pending).toBe("/play");
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("the page that is closing comes back at once, without entering again", async () => {
    open("/about");
    tapHome();
    await tap("/about");

    // No route change will ever say so: the tap itself is the signal.
    expect(phase()).toMatch(BACK);
    expect(
      document.querySelector<HTMLElement>(".wd-expand-layer")!.dataset.reveal,
    ).toBe("settled");
    await endFlight();
    expect(phase()).toBe("open");
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("the scrim comes back from where it was, on its own start value", async () => {
    open("/about");
    tapHome();
    const layer = document.querySelector<HTMLElement>(".wd-expand-layer")!;
    const closingFrom = layer.style.getPropertyValue("--wd-scrim-from");
    layer.querySelector<HTMLElement>(".wd-expand-backdrop")!.style.opacity =
      "0.4";
    await tap("/about");

    expect(layer.style.getPropertyValue("--wd-scrim-in-from")).toBe("0.4");
    // The fade it ends still paints until the phase flips: left as it was.
    expect(layer.style.getPropertyValue("--wd-scrim-from")).toBe(closingFrom);
  });

  it("Escape during a study's close joins it instead of stepping back to the index", async () => {
    open("/work/ai-agents-google");
    tapHome();
    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    await endFlight();

    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.pending).toBe("/");
  });

  it("Escape works in the next study after a close overtook a step back", async () => {
    open("/work/ai-agents-google");
    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(mocks.push).toHaveBeenCalledTimes(1);
    tapHome();
    await endFlight();

    await tap("/work/another");
    await land();
    await endFlight();
    expect(phase()).toBe("open");
    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(mocks.push).toHaveBeenCalledTimes(2);
  });

  it("reduced motion: a close that turns round lands open, on one fade", async () => {
    mocks.reduce = true;
    open("/about");
    tapHome();
    document.querySelector<HTMLElement>(".wd-reader-panel")!.style.opacity =
      "0.4";
    mocks.flights.length = 0;
    await tap("/work");
    await land();
    // Two fades on one property: the first never ends, and the open waited for
    // it, inert, for good.
    expect(mocks.flights.filter(fadesIn)).toHaveLength(1);
    await endFlight();
    expect(phase()).toBe("open");
  });

  describe("Back", () => {
    let onNavigate: (event: unknown) => void = () => undefined;

    beforeEach(() => {
      Object.defineProperty(window, "navigation", {
        configurable: true,
        value: {
          addEventListener: (_: string, listener: typeof onNavigate) => {
            onNavigate = listener;
          },
          removeEventListener: () => undefined,
        },
      });
    });

    const back = () => {
      const event = {
        navigationType: "traverse",
        canIntercept: true,
        defaultPrevented: false,
        intercept: vi.fn(),
        destination: { url: `${window.location.origin}/` },
      };
      act(() => onNavigate(event));

      return event;
    };
    const ghost = () => document.querySelector("[data-exit-ghost]");

    it("during a close carries it on, on a copy, and leaves the nav to that close", async () => {
      open("/about");
      tapHome();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(180);
      });
      const event = back();

      // The route goes at once; without the copy the panel is cut mid-flight.
      expect(event.intercept).toHaveBeenCalledTimes(1);
      expect(ghost()).not.toBeNull();
      expect(
        (ghost() as HTMLElement).style.getPropertyValue("--wd-exit-delay"),
      ).toBe("-180ms");

      await endFlight();
      expect(ghost()).toBeNull();
    });

    it("then a page tapped before the ghost flies keeps the nav", async () => {
      const toHome = vi.fn(() => Promise.resolve());
      const toReader = vi.fn(() => Promise.resolve());
      const release = registerNavDock({ toHome, toReader });
      open("/about");
      // The content phase holds the ghost for its lead.
      Object.defineProperty(Element.prototype, "getAnimations", {
        configurable: true,
        value: () => [{ animationName: "wd-view-out" }],
      });
      back();
      // The visitor is back in the drawer before the ghost has left the ground.
      tapHome();
      await tap("/about");
      expect(toReader).toHaveBeenCalled();
      toHome.mockClear();
      await endFlight();
      delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
      release();

      expect(toHome).not.toHaveBeenCalled();
    });
  });

  it("remembers the destination from the moment it is asked for", () => {
    open("/about");
    onRouterTransitionStart(`${window.location.origin}/work?x=1#y`);
    expect(getDestination()).toBe("/work");
  });
});
