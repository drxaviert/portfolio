import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReadMore, closedScrollMax } from "./read-more";
import { tweenScrollTop } from "@/components/motion/scroll-tween";

/**
 * jsdom lays nothing out, so the reader's layout is worked out here the way the
 * page's grid does it: from 768 the photo stands beside the copy and the taller
 * one sets the height; below, they stack. The numbers are /about at 1440x900.
 */
const PAD = 64;
let page: {
  columns: 1 | 2;
  viewport: number;
  photo: number;
  copy: number;
  rule: number;
  panel: number;
};

const q = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const px = (value: string) => parseFloat(value) || 0;

function mainHeight() {
  const { columns, photo, copy, rule, panel } = page;
  const text = copy + rule + panel + px(q(".read-more").style.marginBottom);

  return columns === 2 ? Math.max(photo, text) : photo + text;
}
const columnHeight = () =>
  Math.max(px(q(".wd-reader-column").style.minHeight), PAD + mainHeight());
const scrollMax = () => Math.max(0, columnHeight() - page.viewport);

const HEIGHTS: Record<string, () => number> = {
  "wd-reader-main": mainHeight,
  "wd-reader-column": columnHeight,
  "read-more__rulebox": () => page.rule,
  "read-more__panel": () => page.panel,
};
const heightOf = (el: Element) => HEIGHTS[el.classList[0]]?.() ?? 0;

let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 0;
let moving = false;
/** The scroll, held to what the page allows as a browser holds it. */
let top = 0;

function frame(now: number) {
  const run = frames;
  frames = new Map();
  act(() => run.forEach((cb) => cb(now)));
}

beforeEach(() => {
  page = {
    columns: 2,
    viewport: 900,
    photo: 980,
    copy: 640,
    rule: 26,
    panel: 793,
  };
  frames = new Map();
  top = 0;
  moving = false;
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    nextFrame += 1;
    frames.set(nextFrame, cb);
    return nextFrame;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal("getComputedStyle", (el: Element) => ({
    height: `${heightOf(el)}px`,
    width: "100px",
    paddingTop: "0px",
    paddingBottom: `${PAD}px`,
    transitionDuration: "0.85s",
    transitionTimingFunction: "cubic-bezier(0.77, 0, 0.175, 1)",
    getPropertyValue: () => "",
  }));
  Object.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value: () => (moving ? [{}] : []),
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return heightOf(this);
    },
  );
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "getAnimations");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setup() {
  const { unmount } = render(
    <div className="wd-reader-scroll">
      <div className="wd-reader-column">
        <div className="wd-reader-main">
          <ReadMore label="If you're interested">
            <p>The long story</p>
          </ReadMore>
        </div>
      </div>
    </div>,
  );
  const scroller = q(".wd-reader-scroll");
  Object.defineProperties(scroller, {
    clientHeight: { get: () => page.viewport },
    scrollHeight: { get: () => page.viewport + scrollMax() },
    scrollTop: {
      get: () => (top = Math.min(top, scrollMax())),
      set: (value: number) => {
        top = Math.min(value, scrollMax());
      },
    },
  });
  const click = () => fireEvent.click(screen.getByRole("button"));
  click();
  for (let i = 0; i < 4; i++) frame(0);

  return { scroller, click, unmount, column: q(".wd-reader-column") };
}

/** Plays the close: the panel shuts over 850ms, the divider's box by 901. */
function play(
  scroller: HTMLElement,
  each: (now: number) => void = () => {},
  until = 960,
) {
  const { panel, rule } = page;
  const seen: number[] = [];
  moving = true;
  for (let now = 0; now <= until; now += 16) {
    const x = Math.min(1, now / 850);
    page.panel = panel * (1 - x * x * (3 - 2 * x));
    if (now > 890) page.rule = 0;
    else page.rule = rule;
    if (x === 1) moving = false;
    each(now);
    frame(now);
    seen.push(scroller.scrollTop);
  }

  return seen;
}

/** One frame of the curve at its steepest is 44px here; a clamp is far more. */
const STEEPEST = 45;
const biggestStep = (seen: number[]) =>
  Math.max(...seen.slice(1).map((y, i) => Math.abs(y - seen[i])));

describe("closedScrollMax (pf-3x9.167)", () => {
  const measure = () => {
    const { scroller, column } = setup();
    const max = closedScrollMax(scroller, column, q(".read-more__panel"));

    expect(q(".read-more").style.marginBottom).toBe("");
    return max;
  };

  it("is the taller photo's page, not the open page less the panel", () => {
    const max = measure();
    expect(max).toBe(980 + PAD - 900);
    // What it was before: 623 - 819, so the scroll ran to 0.
    expect(scrollMax() - page.panel - page.rule).toBeLessThan(0);
  });

  it("is the copy's page where the closed copy is the taller column", () => {
    page.copy = 1100;
    expect(measure()).toBe(1100 + PAD - 900);
  });

  it("is the whole stack in one column", () => {
    page = { ...page, columns: 1, photo: 450, copy: 850 };
    expect(measure()).toBe(450 + 850 + PAD - 900);
  });

  it("is 0 when the closed page fits", () => {
    page.viewport = 1300;
    expect(measure()).toBe(0);
  });

  it("does not count a pin left over from a wider or longer page", () => {
    const { scroller, column } = setup();
    column.style.minHeight = "2400px";
    expect(closedScrollMax(scroller, column, q(".read-more__panel"))).toBe(144);
  });
});

describe("the scroll that follows Show less", () => {
  it.each([0, 71, 144])("leaves a page at %ipx alone", (start) => {
    const { scroller, column, click } = setup();
    top = start;
    click();
    expect(column.style.minHeight).toBe("");
    expect(new Set(play(scroller))).toEqual(new Set([start]));
  });

  it("ends at the closed page's own bottom, with nothing to jump", () => {
    const { scroller, column, click } = setup();
    top = 1e6;
    const start = scroller.scrollTop;
    click();
    const seen = play(scroller);
    expect(start).toBeGreaterThan(500);
    expect(seen.at(-1)).toBe(144);
    expect(Math.min(...seen)).toBe(144);
    expect(biggestStep(seen)).toBeLessThan(STEEPEST);
    expect(column.style.minHeight).toBe("");
  });

  it("measures again when the page is resized on the way", () => {
    const { scroller, click } = setup();
    top = 1e6;
    click();
    const seen = play(scroller, (now) => {
      if (now === 400) page = { ...page, viewport: 700 };
    });
    expect(seen.at(-1)).toBe(344);
    expect(Math.abs(seen.at(-1)! - seen.at(-5)!)).toBeLessThan(2);
  });

  it("eases the page back when a wheel takes the scroll over", () => {
    const { scroller, column, click } = setup();
    top = 1e6;
    click();
    const seen = play(scroller, (now) => {
      if (now === 400) window.dispatchEvent(new Event("wheel"));
    });
    expect(biggestStep(seen)).toBeLessThan(STEEPEST);
    expect(seen.at(-1)).toBe(144);
    expect(column.style.minHeight).toBe("");
  });

  it("never pulls down a reader who scrolls up past it", () => {
    const { scroller, click } = setup();
    top = 1e6;
    click();
    const seen = play(scroller, (now) => {
      if (now !== 400) return;
      window.dispatchEvent(new Event("wheel"));
      top = 20;
    });
    expect(seen.at(-1)).toBe(20);
  });

  it("holds its place on a reopen, and lets go once the panel rests", () => {
    const { scroller, column, click } = setup();
    top = 1e6;
    click();
    play(scroller, undefined, 400);
    const at = scroller.scrollTop;
    click();
    frame(416);
    expect(scroller.scrollTop).toBe(at);
    expect(column.style.minHeight).not.toBe("");
    page.panel = 793;
    moving = false;
    frame(832);
    expect(column.style.minHeight).toBe("");
    expect(scroller.scrollTop).toBe(at);
  });

  it.each([
    ["the panel comes to rest", true],
    ["no transition ever starts", false],
  ])("drops a pin left by another scroll on reopen: %s", (_, transition) => {
    const { scroller, column, click } = setup();
    top = 1e6;
    click();
    play(scroller, undefined, 300);
    // "↑ Top" on the same scroller ends the follow while the panel moves.
    act(() => void tweenScrollTop(scroller, 0));
    // A reopen before the panel has moved starts nothing to end.
    moving = transition;
    click();
    frame(316);
    page.panel = 793;
    moving = false;
    if (transition) fireEvent.transitionEnd(q(".read-more__panel"));
    frame(732);
    expect(column.style.minHeight).toBe("");
  });

  it("runs nothing under reduced motion", () => {
    const { column, click } = setup();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    top = 1e6;
    click();
    expect(column.style.minHeight).toBe("");
  });

  it("leaves no pin behind when the page goes away mid-close", () => {
    const { scroller, column, click, unmount } = setup();
    top = 1e6;
    click();
    play(scroller, undefined, 300);
    expect(column.style.minHeight).not.toBe("");
    unmount();
    expect(column.style.minHeight).toBe("");
  });
});
