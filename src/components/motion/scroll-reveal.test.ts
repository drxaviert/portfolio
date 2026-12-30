import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { armScrollReveal, REST_MS, SCROLL_REVEAL } from "./scroll-reveal";

const source = (file: string) =>
  readFileSync(join(process.cwd(), "src", "components", file), "utf8");

/** Observers in the order they are made: the box, then the line. */
class FakeObserver {
  static made: FakeObserver[] = [];
  targets = new Set<Element>();

  constructor(
    private callback: (entries: IntersectionObserverEntry[]) => void,
    readonly options: IntersectionObserverInit,
  ) {
    FakeObserver.made.push(this);
  }

  observe = (element: Element) => void this.targets.add(element);
  unobserve = (element: Element) => void this.targets.delete(element);
  disconnect = () => this.targets.clear();

  report(...crossings: [Element, boolean][]) {
    this.callback(
      crossings.map(
        ([target, isIntersecting]) =>
          ({ target, isIntersecting }) as unknown as IntersectionObserverEntry,
      ),
    );
  }
}

const BOX_HEIGHT = 900;
let box: HTMLElement;
let disarm: () => void;
let time = 0;

const get = (id: string) => box.querySelector<HTMLElement>(`#${id}`)!;
const state = (id: string) => get(id).getAttribute(SCROLL_REVEAL);
const inBox = () => FakeObserver.made[0];
const line = () => FakeObserver.made[1];

function scrollBy(px: number, ms = 16) {
  box.scrollTop += px;
  time += ms;
  const event = new Event("scroll");
  Object.defineProperty(event, "timeStamp", { value: time });
  box.dispatchEvent(event);
}

/** `first` is on screen at the open; the rest is below the fold. */
function arm() {
  disarm = armScrollReveal(box);
  inBox().report(
    [get("first"), true],
    [get("text"), false],
    [get("row"), false],
    [get("tile"), false],
    [get("nav"), false],
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeObserver.made = [];
  time = 0;
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  box = document.createElement("div");
  box.innerHTML = `
    <div class="wd-reader-main">
      <div class="wd-prose">
        <figure class="wd-fig" id="first"></figure>
        <p id="text"><a href="#x" id="link">x</a></p>
        <div class="wd-fig-row" id="row"><figure class="wd-fig" id="tile"></figure></div>
      </div>
      <nav class="wd-projnav" id="nav"></nav>
    </div>`;
  document.body.append(box);
  Object.defineProperty(box, "clientHeight", { value: BOX_HEIGHT });
  box.getBoundingClientRect = () => ({ bottom: BOX_HEIGHT }) as DOMRect;
});

afterEach(() => {
  disarm?.();
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("what waits", () => {
  it("hides nothing until the observer has reported", () => {
    disarm = armScrollReveal(box);

    expect(inBox().targets.size).toBe(5);
    expect(box.querySelector(`[${SCROLL_REVEAL}]`)).toBeNull();
  });

  it("leaves what is on screen alone and holds what is below the fold", () => {
    arm();

    expect(state("first")).toBeNull();
    expect(["text", "tile", "nav"].map(state)).toEqual([
      "wait",
      "wait",
      "wait",
    ]);
  });

  it("reveals a row by its figures, so the row itself never hides", () => {
    arm();

    expect(state("row")).toBe("done");
    expect(line().targets.has(get("row"))).toBe(false);
    expect(line().targets.has(get("tile"))).toBe(true);
  });

  it("does nothing without IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    armScrollReveal(box)();

    expect(box.querySelector(`[${SCROLL_REVEAL}]`)).toBeNull();
  });
});

describe("the reveal", () => {
  it("enters once at the line, then rests", () => {
    arm();
    line().report([get("text"), true]);
    expect(state("text")).toBe("in");
    expect(line().targets.has(get("text"))).toBe(false);

    const end = new Event("animationend", { bubbles: true });
    Object.assign(end, { animationName: "wd-enter-fade" });
    get("text").dispatchEvent(end);
    expect(state("text")).toBe("done");

    line().report([get("text"), true]);
    expect(state("text")).toBe("done");
  });

  it("reveals what is on screen short of the line once the scroll rests", () => {
    arm();
    inBox().report([get("nav"), true]);
    vi.advanceTimersByTime(REST_MS - 1);
    scrollBy(20);
    vi.advanceTimersByTime(REST_MS - 1);
    expect(state("nav")).toBe("wait");

    vi.advanceTimersByTime(1);
    expect(state("nav")).toBe("in");
    expect(state("tile")).toBe("wait");
  });
});

describe("content the reader did not scroll to by hand shows at once", () => {
  it("a jump: everything down to the foot of the box, in the same event", () => {
    arm();
    get("text").getBoundingClientRect = () => ({ top: -2000 }) as DOMRect;
    get("tile").getBoundingClientRect = () => ({ top: 300 }) as DOMRect;
    get("nav").getBoundingClientRect = () => ({ top: 1500 }) as DOMRect;
    scrollBy(3000, 5000);

    expect(["text", "tile", "nav"].map(state)).toEqual([
      "done",
      "done",
      "wait",
    ]);
  });

  it("an ordinary scroll is not a jump", () => {
    arm();
    scrollBy(60);
    scrollBy(100);

    expect(state("text")).toBe("wait");
  });

  it.each([
    ["End", {}],
    ["PageDown", {}],
    ["f", { ctrlKey: true }],
    ["g", { metaKey: true }],
  ])("the %s key shows the whole page", (key, modifiers) => {
    arm();
    window.dispatchEvent(new KeyboardEvent("keydown", { key, ...modifiers }));

    expect(box.querySelector(`[${SCROLL_REVEAL}="wait"]`)).toBeNull();
    expect(box.querySelector(`[${SCROLL_REVEAL}="in"]`)).toBeNull();
  });

  it("other keys, and keys a dialog has taken, do not", () => {
    arm();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "f" }));
    const taken = new KeyboardEvent("keydown", {
      key: "ArrowDown",
      cancelable: true,
    });
    taken.preventDefault();
    window.dispatchEvent(taken);

    expect(state("text")).toBe("wait");
  });

  it("focus shows the block it lands in", () => {
    arm();
    get("link").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));

    expect(state("text")).toBe("done");
    expect(state("tile")).toBe("wait");
  });
});

it("undoes everything", () => {
  arm();
  line().report([get("text"), true]);
  disarm();

  expect(box.querySelector(`[${SCROLL_REVEAL}]`)).toBeNull();
  expect(FakeObserver.made.every(({ targets }) => targets.size === 0)).toBe(
    true,
  );
});

describe("scroll-reveal.css", () => {
  const css = source("motion/scroll-reveal.css")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

  it("plays the page's own entrance, on its tokens and no timing of its own", () => {
    expect(css).toMatch(
      /"in"\] \{ animation: wd-enter-fade var\(--wd-enter-duration\) var\(--wd-enter-ease\) backwards, wd-enter-defocus var\(--wd-enter-duration\) var\(--wd-enter-blur-ease\) backwards;/,
    );
    expect(css).not.toMatch(/\d(ms|s)\b|cubic-bezier|transition/);
  });

  it("puts no blur on a block with a video or a canvas in it", () => {
    const rule = css.match(/:has\(video, canvas\) \{([^}]*)\}/)![1];

    expect(rule).toContain("wd-enter-fade");
    expect(rule).not.toContain("defocus");
  });

  it("hides on a screen only, so a print has the whole page", () => {
    const rules = css.replace(/@keyframes [\w-]+ \{( \w+ \{[^}]*\})* \}/g, "");
    expect(rules.match(/opacity: 0/g)).toHaveLength(1);
    expect(css).toMatch(/@media screen \{ [^{}]*"wait"\] \{ opacity: 0; \}/);
  });

  it("is on every page that enters with the panel", () => {
    for (const file of [
      "work/reader.tsx",
      "play/play-reader.tsx",
      "about/about-reader.tsx",
    ]) {
      expect(source(file), file).toContain("<ScrollRevealBox");
    }
  });
});
