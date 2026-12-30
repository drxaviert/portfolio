import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  announceOverlayClosing,
  announceOverlayOpened,
} from "@/components/work/overlay-exit";
import { FeatureCards } from "./feature-cards";

/**
 * pf-3x9.184: a drawer over the home cards only pauses their clips. Every card
 * keeps its own <video> element through the open, the landing and the close, so
 * a side card stopped part-way has nothing to reload: no poster, then a jump to
 * the saved time. Each way in and out is the same three signals (the route, the
 * landing, the close flight), so the orders below cover them all.
 */
const ITEMS = Array.from({ length: 6 }, (_, i) => ({
  kind: "work" as const,
  slug: `s${i}`,
  title: `Study ${i}`,
}));
const covers = Object.fromEntries(
  ITEMS.map(({ slug }) => [
    slug,
    { poster: `/${slug}.jpg`, video: `/${slug}.mp4` },
  ]),
);

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/components/work/warm-reader", () => ({ WarmReader: () => null }));
vi.mock("../home-layout", () => ({
  HomeLayout: () => (
    <div data-orientation="horizontal" className="car-row">
      {ITEMS.map((item, slot) => (
        <div
          key={item.slug}
          aria-roledescription="slide"
          data-item={item.slug}
          data-slot={slot}
        >
          <div className="car-content" />
        </div>
      ))}
    </div>
  ),
}));

let saveData = false;
const playing = new Set<HTMLMediaElement>();

beforeEach(() => {
  pathname = "/";
  saveData = false;
  playing.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("min-width") || query.includes("hover"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  Object.defineProperty(navigator, "connection", {
    configurable: true,
    get: () => ({ saveData }),
  });
  const media = HTMLMediaElement.prototype;
  vi.spyOn(media, "play").mockImplementation(async function (
    this: HTMLMediaElement,
  ) {
    playing.add(this);
  });
  vi.spyOn(media, "pause").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    playing.delete(this);
  });
  vi.spyOn(media, "paused", "get").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    return !playing.has(this);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ui = () => <FeatureCards items={ITEMS} covers={covers} playCard={null} />;

function setup() {
  const view = render(ui());
  const root = view.container;
  const slide = (slug: string) =>
    root.querySelector<HTMLElement>(`[data-item="${slug}"]`)!;
  const point = (target: Element, type: string) =>
    act(() => {
      const event = new MouseEvent(type, { bubbles: type !== "pointerleave" });
      Object.defineProperty(event, "pointerType", { value: "mouse" });
      target.dispatchEvent(event);
    });
  return {
    clip: (slug: string) => slide(slug).querySelector("video"),
    clips: () => [...root.querySelectorAll("video")],
    running: () =>
      [...root.querySelectorAll("video")]
        .filter((v) => playing.has(v))
        .map((v) => v.closest<HTMLElement>("[data-item]")!.dataset.item),
    hover: (slug: string) =>
      point(slide(slug).querySelector(".car-content")!, "pointerover"),
    leave: () => point(root.querySelector("[data-fc]")!, "pointerleave"),
    route: (to: string) => {
      pathname = to;
      act(() => view.rerender(ui()));
    },
    opened: () => act(() => announceOverlayOpened()),
    closing: () => act(() => announceOverlayClosing()),
  };
}
type Page = ReturnType<typeof setup>;

const trips: Record<string, (page: Page) => void> = {
  "open, land, close": (p) => {
    p.route("/work");
    p.opened();
    p.closing();
    p.route("/");
  },
  "browser Back: the route flips before the flight": (p) => {
    p.route("/about");
    p.opened();
    p.route("/");
  },
  "closed before it landed": (p) => {
    p.route("/work");
    p.closing();
    p.route("/");
  },
  "reopened during the close, then closed": (p) => {
    p.route("/work");
    p.opened();
    p.closing();
    p.route("/about");
    p.opened();
    p.closing();
    p.route("/");
  },
};

describe("a drawer over the cards only pauses their clips (pf-3x9.184)", () => {
  it.each(Object.entries(trips))("%s", (_, trip) => {
    const page = setup();
    // Two side cards play in turn and stop part-way.
    page.hover("s1");
    page.hover("s2");
    page.leave();
    const before = page.clips();
    // The front card, the three warmed ones; nothing further out.
    expect(before).toHaveLength(4);
    expect(page.running()).toEqual(["s0"]);

    trip(page);

    expect(page.clips()).toEqual(before);
    expect(before.every((clip) => clip.isConnected)).toBe(true);
    expect(page.running()).toEqual(["s0"]);
  });

  it("runs no clip under the drawer, and keeps them from open to close", () => {
    const page = setup();
    page.hover("s1");
    const before = page.clips();

    page.route("/work");
    expect(page.clips()).toEqual(before);
    expect(page.running()).toEqual([]);
    page.opened();
    expect(page.clips()).toEqual(before);
    expect(page.running()).toEqual([]);

    // The pointer never left the side card, so it plays on with the front one.
    page.closing();
    expect(page.running()).toEqual(["s0", "s1"]);
  });

  it("keeps the last hovered clip with data saver on, when none are warmed", () => {
    saveData = true;
    const page = setup();
    page.hover("s1");
    page.leave();
    const clip = page.clip("s1");
    expect(clip).not.toBeNull();

    trips["open, land, close"](page);

    expect(page.clip("s1")).toBe(clip);
  });

  it("mounts nothing under a drawer the page was loaded into", () => {
    pathname = "/work";
    const page = setup();
    page.opened();
    expect(page.clips()).toHaveLength(0);
    page.closing();
    expect(page.running()).toEqual(["s0"]);
  });
});
