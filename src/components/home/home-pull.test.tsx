import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mq } from "@/lib/breakpoints";
import { holdHomeCovered } from "./home-cover";
import { HomePull } from "./home-pull";

const root = document.documentElement;
let frames: Map<number, FrameRequestCallback>;
let frameId: number;
let clock: number;
let media: Record<string, boolean>;
let listeners: Map<string, Set<() => void>>;

/** Runs `count` frames of 8ms. */
function run(count: number) {
  for (let i = 0; i < count; i++) {
    clock += 8;
    const due = [...frames.values()];
    frames.clear();
    due.forEach((callback) => callback(clock));
  }
}

function wheel(deltaY: number, init: WheelEventInit = {}, target?: Element) {
  const event = new WheelEvent("wheel", { deltaY, bubbles: true, ...init });
  Object.defineProperty(event, "timeStamp", { value: clock });
  (target ?? frame()).dispatchEvent(event);
}

const frame = () => document.querySelector<HTMLElement>("[data-home-frame]")!;
const dock = () => document.querySelector<HTMLElement>("[data-nav-dock]")!;
const offset = (element = frame()) =>
  parseFloat(element.style.translate.split(" ")[1] ?? "0");

function setPage(scrollHeight: number, clientHeight: number, top = 0) {
  const page = document.scrollingElement ?? root;
  for (const [name, value] of Object.entries({
    scrollHeight,
    clientHeight,
    scrollTop: top,
  })) {
    Object.defineProperty(page, name, { value, configurable: true });
  }
}

beforeEach(() => {
  frames = new Map();
  frameId = 0;
  clock = 1000;
  media = { [mq.topNav]: true };
  listeners = new Map();
  if (!document.scrollingElement) {
    Object.defineProperty(document, "scrollingElement", {
      value: root,
      configurable: true,
    });
  }
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++frameId, callback);
    return frameId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return media[query] ?? false;
    },
    media: query,
    addEventListener: (_: string, fn: () => void) =>
      listeners.set(query, (listeners.get(query) ?? new Set()).add(fn)),
    removeEventListener: (_: string, fn: () => void) =>
      listeners.get(query)?.delete(fn),
  }));
  root.dataset.entrancePlayed = "true";
  vi.stubGlobal("innerHeight", 900);
  setPage(900, 900);
  document.body.innerHTML =
    '<main data-home-root><div data-home-frame><a href="#">card</a></div></main><div data-nav-dock></div>';
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.removeAttribute("style");
  delete root.dataset.entrancePlayed;
});

describe("HomePull", () => {
  it("moves the composition and the nav together, against the scroll", () => {
    render(<HomePull />);
    wheel(100);
    run(10);

    expect(offset()).toBeLessThan(-5);
    expect(dock().style.translate).toBe(frame().style.translate);
    expect(frame().style.willChange).toBe("translate");
  });

  it("leaves nothing on the elements at rest and says the cards moved", () => {
    const moved = vi.fn();
    render(<HomePull />);
    window.addEventListener("scroll", moved);
    wheel(-100);
    run(5);
    expect(offset()).toBeGreaterThan(0);
    expect(moved).not.toHaveBeenCalled();
    run(120);
    window.removeEventListener("scroll", moved);

    for (const element of [frame(), dock()]) {
      expect(element.style.translate).toBe("");
      expect(element.style.willChange).toBe("");
    }
    expect(frames.size).toBe(0);
    expect(moved).toHaveBeenCalledTimes(1);
  });

  it("never cancels the wheel", () => {
    render(<HomePull />);
    const event = new WheelEvent("wheel", { deltaY: 100, cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });

  it.each([
    ["the entrance is playing", () => delete root.dataset.entrancePlayed],
    [
      "the page's scroll is locked (drawer, dialog)",
      () => (document.body.style.overflow = "hidden"),
    ],
    ["the nav is the phone dock", () => (media[mq.topNav] = false)],
    [
      "motion is reduced",
      () => (media["(prefers-reduced-motion: reduce)"] = true),
    ],
  ])("does nothing while %s", (_, arrange) => {
    arrange();
    render(<HomePull />);
    wheel(100);
    run(5);

    expect(frame().style.translate).toBe("");
    expect(frame().style.willChange).toBe("");
  });

  it("lets a pull already out spring home when an overlay opens", () => {
    render(<HomePull />);
    wheel(100);
    run(10);
    const out = offset();
    document.body.style.overflow = "hidden";
    wheel(100);
    run(1);
    expect(offset()).not.toBe(0);
    expect(Math.abs(offset() - out)).toBeLessThan(5);
    run(120);
    expect(frame().style.translate).toBe("");
  });

  it("drops the pull at once when the drawer has covered the page", () => {
    render(<HomePull />);
    wheel(100);
    run(5);
    const release = holdHomeCovered();
    run(1);
    release();

    expect(frame().style.translate).toBe("");
    expect(frames.size).toBe(0);
  });

  it("drops the pull when the window leaves the composed layout", () => {
    render(<HomePull />);
    wheel(100);
    run(5);
    media[mq.topNav] = false;
    listeners.get(mq.topNav)?.forEach((fn) => fn());

    expect(frame().style.translate).toBe("");
    expect(dock().style.willChange).toBe("");
  });

  it("pulls less on a shorter window, with no step on the way", () => {
    const peakAt = (height: number) => {
      vi.stubGlobal("innerHeight", height);
      const { unmount } = render(<HomePull />);
      wheel(100);
      run(11);
      const peak = Math.abs(offset());
      unmount();
      clock += 1000;
      return peak;
    };
    const full = peakAt(900);

    expect(peakAt(1200)).toBeCloseTo(full, 1);
    expect(peakAt(800) / full).toBeCloseTo(0.7, 1);
    expect(peakAt(700) / full).toBeCloseTo(0.47, 1);
    expect(peakAt(600) / full).toBeCloseTo(0.3, 1);
    // Just under full is just under full.
    expect(peakAt(898) / full).toBeGreaterThan(0.98);
  });

  it("takes a new window height while a pull is out", () => {
    render(<HomePull />);
    wheel(100);
    run(9);
    const before = offset();
    vi.stubGlobal("innerHeight", 600);
    window.dispatchEvent(new Event("resize"));
    run(1);

    expect(offset() / before).toBeGreaterThan(0.25);
    expect(offset() / before).toBeLessThan(0.36);
  });

  it("pulls only past the end of a page that scrolls", () => {
    setPage(1000, 900, 0);
    render(<HomePull />);
    // The browser has already scrolled to the end by the time this event is
    // heard, but no scroll event has been sent yet: it was a scroll.
    setPage(1000, 900, 100);
    wheel(100);
    run(5);
    expect(frame().style.translate).toBe("");

    window.dispatchEvent(new Event("scroll"));
    wheel(100);
    run(5);
    expect(offset()).toBeLessThan(0);
    run(120);

    // And upwards there is room again.
    wheel(-100);
    run(5);
    expect(frame().style.translate).toBe("");
  });

  it("never lets the nav it pushes down make the page scroll", () => {
    render(<HomePull />);
    wheel(-100);
    run(10);
    expect(root.style.overflow).toBe("hidden");

    // The nav past the window's edge reads as page to scroll. A new gesture
    // mid-return must not believe it.
    setPage(940, 900, 0);
    clock += 300;
    const out = offset();
    wheel(100);
    run(20);
    expect(offset()).toBeLessThan(out - 10);

    setPage(900, 900, 0);
    run(200);
    expect(root.style.overflow).toBe("");
  });

  it("keeps the scrollbar of a page that has one", () => {
    setPage(1000, 900, 0);
    render(<HomePull />);
    wheel(-100);
    run(10);

    expect(offset()).toBeGreaterThan(0);
    expect(root.style.overflow).toBe("");
  });

  it("leaves a box that scrolls by itself its wheel", () => {
    const box = document.createElement("div");
    box.style.overflowY = "auto";
    Object.defineProperty(box, "scrollHeight", { value: 500 });
    Object.defineProperty(box, "clientHeight", { value: 100 });
    frame().append(box);
    render(<HomePull />);
    wheel(100, {}, box);
    run(5);

    expect(frame().style.translate).toBe("");
  });

  it("cleans up after itself on unmount", () => {
    const { unmount } = render(<HomePull />);
    wheel(100);
    run(5);
    unmount();
    expect(frame().style.translate).toBe("");
    wheel(100);
    run(5);
    expect(frame().style.translate).toBe("");
  });
});

describe("home-pull.css", () => {
  const css = readFileSync(join(__dirname, "home-pull.css"), "utf8").replace(
    /\s+/g,
    " ",
  );

  it("turns the browser's bounce off exactly where the pull runs", () => {
    // mq.topNav, repeated: CSS cannot read it.
    const gate =
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

    expect(css).toContain(
      `@media ${mq.topNav
        .split(", ")
        .map((query) => `${query} and ${gate}`)
        .join(", ")}`,
    );
    // Only the vertical one: sideways is the browser's swipe back.
    expect(css).not.toMatch(/overscroll-behavior:/);
    expect(css).not.toMatch(/overscroll-behavior-x/);
  });
});
