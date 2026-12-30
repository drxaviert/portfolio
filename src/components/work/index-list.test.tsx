import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { setIndexLayout, setIndexView } from "@/lib/index-view";
import { IndexList, type IndexEntry } from "./index-list";
import { CLIP_AGAIN_MS, CLIP_INTENT_MS } from "./tile-clip";
import { ViewSwitch } from "./view-switch";
import { INDEX_SCROLL_ID } from "./work-index-ids";

const FRAME_MS = 16;
const root = document.documentElement;
const clip = (name: string) => ({
  src: `/${name}.mp4`,
  poster: `/${name}.jpg`,
  width: 16,
  height: 9,
});
const entries: IndexEntry[] = ["a", "b", "c"].map((slug) => ({
  slug,
  href: `/x/${slug}`,
  title: slug.toUpperCase(),
  year: "2025",
  role: "Web",
  thumb: { url: `/thumbs/${slug}.webp`, width: 384, height: 216 },
  clip: clip(slug),
}));

/** What the browser answers yes to. */
let media: string[] = [];
const WIDE = "(min-width: 1024px)";
const HOVER = "(hover: hover) and (pointer: fine)";
const REDUCED = "(prefers-reduced-motion: reduce)";

function show() {
  return render(
    <ThemeProvider>
      <div id={INDEX_SCROLL_ID}>
        <ViewSwitch />
        <IndexList entries={entries} label="Things" />
      </div>
    </ThemeProvider>,
  ).container;
}
/** The three tiles side by side: 100px each on a 127px picture, 12px apart. */
function layOut() {
  const style = window.getComputedStyle.bind(window);
  vi.stubGlobal("getComputedStyle", (element: Element) => {
    const width = element.matches("li")
      ? "100px"
      : element.matches(".media-thumb")
        ? "127px"
        : undefined;
    return width || element.matches("ul")
      ? {
          width,
          height: "80px",
          columnGap: "12px",
          paddingInlineStart: "0px",
        }
      : style(element);
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(80);
  covered = false;
  document.elementFromPoint = (x, y) =>
    covered || x > 324 || y > 80
      ? document.body
      : document.querySelectorAll(".wd-work-row")[Math.floor(x / 112)];
}
/** Something else is on top of the grid. */
let covered = false;
const point = (container: HTMLElement, index: number, y = 10) =>
  fireEvent.pointerMove(container.querySelectorAll(".wd-work-row")[index], {
    clientX: 50 + index * 112,
    clientY: y,
  });
/** Off the grid, on the page. */
const away = () =>
  fireEvent.pointerMove(document.body, { clientX: 900, clientY: 900 });
/** What the browser sends when the page changed under a still pointer. */
const arrive = (container: HTMLElement, index: number) =>
  fireEvent.pointerOver(container.querySelectorAll(".wd-work-row")[index], {
    clientX: 50 + index * 112,
    clientY: 10,
  });
const open = (container: HTMLElement) =>
  container.querySelector<HTMLElement>("[data-work-current]")?.dataset.workSlug;
const rest = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  media = [WIDE, HOVER];
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: media.includes(query),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  root.dataset.indexView = root.dataset.indexLayout = "grid";
  layOut();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  delete root.dataset.indexView;
  delete root.dataset.indexLayout;
});

describe("the switch", () => {
  it("is a labelled pair with one side pressed, and sets the shared choice", () => {
    show();
    const list = screen.getByRole("button", { name: "List" });
    const grid = screen.getByRole("button", { name: "Grid" });

    expect(screen.getByRole("group", { name: "View" })).toContainElement(grid);
    expect(grid).toHaveAttribute("aria-pressed", "true");
    expect(list).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(list);

    expect(list).toHaveAttribute("aria-pressed", "true");
    expect(root.dataset.indexView).toBe("list");
  });

  it("shows a remembered choice from CSS until the capsule is placed", () => {
    const { container } = render(<ViewSwitch />);
    const css = readFileSync(join(__dirname, "view-switch.css"), "utf8");

    // No layout here, so nothing is measured: no capsule, and <html> decides.
    expect(container.querySelector("[data-placed]")).toBeNull();
    expect(container.querySelector("path[d]")).toBeNull();
    expect(css).toContain(
      'html[data-index-view="grid"] .wd-view-option[data-view="grid"]',
    );
    // The fill is given up only to a capsule that is there and will show.
    expect(css.replace(/\s+/g, " ")).toContain(
      "@media (prefers-reduced-motion: no-preference) and (forced-colors: none) { .wd-view-switch .shape-layer[data-placed] ~ .wd-view-option { background: transparent; } }",
    );
    // The capsules come first, under the labels, and out of the a11y tree.
    const [hover, selected, ...options] = container.firstElementChild!.children;
    expect([hover, selected].every((l) => l.ariaHidden === "true")).toBe(true);
    expect(options.map((o) => o.tagName)).toEqual(["BUTTON", "BUTTON"]);
  });

  it("only exists from 1024, like the grid", () => {
    const read = (name: string) =>
      readFileSync(join(__dirname, name), "utf8").replace(/\r\n/g, "\n");

    expect(read("view-switch.css")).toMatch(
      /\.wd-view-switch \{\n {2}display: none;\n\}\n\n@media \(min-width: 1024px\)/,
    );
    // Every rule that lays out the grid sits in the one 1024 query.
    const grid = read("index-grid.css");
    const outside = grid.replace(
      /@media \(min-width: 1024px\)[^{]*\{[\s\S]*?\n\}/g,
      "",
    );
    expect(grid).toContain('html[data-index-layout="grid"]');
    expect(outside).not.toContain("data-index-layout=");
  });
});

describe("a tile's clip", () => {
  it("waits until the tile is open, one at a time, and is dropped after", () => {
    const container = show();
    const videos = () => [...container.querySelectorAll("video")];

    point(container, 0);
    rest(CLIP_INTENT_MS - 1);
    point(container, 1);
    rest(CLIP_INTENT_MS - 1);
    expect(videos()).toHaveLength(0);

    rest(1);
    expect(videos().map((v) => v.getAttribute("src"))).toEqual(["/b.mp4"]);
    expect(videos()[0].closest("li")).toHaveAttribute("data-work-current");

    const pause = vi.mocked(HTMLMediaElement.prototype.pause);
    pause.mockClear();
    fireEvent.timeUpdate(videos()[0]);
    away();
    expect(pause).toHaveBeenCalled();
    // It fades first.
    rest(199);
    expect(videos()).toHaveLength(1);
    rest(1);
    expect(videos()).toHaveLength(0);
  });

  it("lets go at once of one that has not shown yet", () => {
    const container = show();
    point(container, 0);
    rest(CLIP_INTENT_MS);
    expect(container.querySelector("video")).not.toBeNull();
    away();
    rest(0);
    expect(container.querySelector("video")).toBeNull();
  });

  it("comes sooner once it has been loaded to the end", () => {
    const container = show();
    point(container, 2);
    rest(CLIP_INTENT_MS);
    const video = container.querySelector("video")!;
    Object.defineProperties(video, {
      duration: { value: 4 },
      buffered: { value: { length: 1, start: () => 0, end: () => 4 } },
    });
    away();
    rest(500);
    expect(container.querySelector("video")).toBeNull();
    point(container, 2);
    rest(CLIP_AGAIN_MS);
    expect(container.querySelector("video")).not.toBeNull();
  });

  it("stays a still until the clip has painted a frame", () => {
    const container = show();
    point(container, 0);
    rest(CLIP_INTENT_MS);
    const video = container.querySelector("video")!;
    expect(video).not.toHaveAttribute("data-shown");
    fireEvent.timeUpdate(video);
    expect(video).toHaveAttribute("data-shown");
  });

  it.each([
    ["reduced motion", () => media.push(REDUCED)],
    ["the list", () => (root.dataset.indexView = "list")],
    ["a window under 1024", () => (media = [HOVER])],
  ])("never plays with %s", (_name, set) => {
    set();
    const container = show();
    point(container, 0);
    rest(1000);
    rest(1000);
    expect(container.querySelector("video")).toBeNull();
  });
});

describe("the focus wall", () => {
  /** Each card as painted: its height, 80 at rest, and its width. */
  const cards = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>(".media-thumb")].map(
      ({ style }) => {
        const [, right, , left] = style.clipPath.split(" ").map(parseFloat);
        const scale = Number(/scale\((.*)\)/.exec(style.transform)?.[1]);
        return { width: (127 - left - right) * scale, height: 80 * scale };
      },
    );
  /** Each window's width: the card without its growth, half as much across. */
  const windows = (container: HTMLElement) =>
    cards(container).map(
      ({ width, height }) => Math.round((width - (height - 80) / 2) * 10) / 10,
    );
  const sum = (widths: number[]) => widths.reduce((a, b) => a + b, 0);

  it("tells every tile the length of its row", () => {
    const rows = [...show().querySelectorAll("li")].map(
      (item) => item.dataset.tileRow,
    );
    expect(rows).toEqual(["3", "3", "3"]);
  });

  it("opens the tile under the pointer and closes with nothing left behind", () => {
    const container = show();
    point(container, 1);
    rest(100);
    expect(sum(windows(container))).toBeCloseTo(300, 0);
    rest(1500);
    expect(windows(container)).toEqual([86.5, 127, 86.5]);

    away();
    rest(2000);
    expect(windows(container)).toEqual([NaN, NaN, NaN]);
  });

  it("grows the open card 5px up and down and 2.5px a side, with its window", () => {
    const container = show();
    point(container, 1);
    rest(80);
    const half = cards(container)[1];
    expect(half.height).toBeGreaterThan(83);
    expect(half.height).toBeLessThan(89);
    // One movement: the same share of both ways.
    expect((half.height - 80) / 10).toBeCloseTo(
      (windows(container)[1] - 100) / 27,
      2,
    );

    rest(1500);
    const [left, open, right] = cards(container);
    expect(open.height).toBeCloseTo(90, 2);
    expect(open.width).toBeCloseTo(132, 1);
    expect([left.height, right.height]).toEqual([80, 80]);
    const frame = container.querySelectorAll<HTMLElement>(".media-thumb")[1];
    expect(frame.style.transform).toMatch(/, -5px\) scale/);
    expect(frame).toContainElement(container.querySelector("video"));

    // Turned round half way, no card jumps.
    point(container, 2);
    rest(FRAME_MS);
    expect(cards(container)[1].height).toBeGreaterThan(87);
    rest(1500);
    expect(cards(container).map(({ height }) => Math.round(height))).toEqual([
      80, 80, 90,
    ]);
  });

  it("grows a tile that is alone, with no window to open", () => {
    const container = render(
      <ThemeProvider>
        <div id={INDEX_SCROLL_ID}>
          <IndexList entries={entries.slice(0, 1)} label="One" />
        </div>
      </ThemeProvider>,
    ).container;
    point(container, 0);
    rest(1000);
    expect(cards(container)[0].height).toBeCloseTo(90, 2);
    away();
    rest(1000);
    expect(
      container.querySelector<HTMLElement>(".media-thumb")!.style.transform,
    ).toBe("");
  });

  it("opens and closes in the stylesheet's durations", () => {
    root.style.setProperty("--wd-wall-open", "1000ms");
    root.style.setProperty("--wd-wall-close", "100ms");
    const container = show();
    point(container, 1);
    rest(300);
    const early = windows(container)[1];
    expect(early).toBeGreaterThan(101);
    expect(early).toBeLessThan(120);
    rest(1200);
    away();
    rest(200);
    expect(windows(container)).toEqual([NaN, NaN, NaN]);
    root.removeAttribute("style");
  });

  it.each(["the other view", "a narrow window"])(
    "leaves nothing of an open row for %s",
    (change) => {
      const resized = new Set<() => void>();
      vi.stubGlobal("matchMedia", (query: string) => ({
        get matches() {
          return media.includes(query);
        },
        media: query,
        addEventListener: (_: string, heard: () => void) => resized.add(heard),
        removeEventListener: (_: string, heard: () => void) =>
          resized.delete(heard),
      }));
      const leg = { onfinish: null as null | (() => void), cancel() {} };
      vi.spyOn(Element.prototype, "animate").mockReturnValue(
        leg as unknown as Animation,
      );
      const container = show();
      point(container, 2);
      rest(100);
      const written = () =>
        [
          ...container.querySelectorAll<HTMLElement>(
            "li a, .media-thumb, .media-thumb-edge",
          ),
        ].filter(({ style }) => style.length > 0);
      expect(written().length).toBeGreaterThan(0);

      if (change === "the other view") {
        act(() => setIndexView("list"));
        // The grid on its way out stays as it was painted.
        expect(written().length).toBeGreaterThan(0);
        act(() => leg.onfinish?.());
        expect(root.dataset.indexLayout).toBe("list");
      } else {
        media = [HOVER];
        act(() => resized.forEach((heard) => heard()));
      }
      expect(written()).toEqual([]);
    },
  );

  it("answers a pointer that only passes, in the frame it enters, tile by tile", () => {
    const container = show();
    const seen = [0, 1, 2].map((n) => {
      point(container, n);
      expect(open(container)).toBe(["a", "b", "c"][n]);
      const before = windows(container)[n] || 100;
      rest(FRAME_MS);
      return windows(container)[n] - before;
    });
    seen.forEach((grown) => expect(grown).toBeGreaterThan(0));
    // A row in passing is still one row.
    expect(sum(windows(container))).toBeCloseTo(300, 0);
    away();
    expect(open(container)).toBeUndefined();
    expect(container.querySelector("video")).toBeNull();
  });

  it("holds the open tile a little way past the list, and no further", () => {
    const container = show();
    const at = (x: number, y: number) =>
      fireEvent.pointerMove(document.body, { clientX: x, clientY: y });
    const page = container.querySelector(`#${INDEX_SCROLL_ID}`)!;
    const list = document.elementFromPoint;
    document.elementFromPoint = (x, y) =>
      x < 0 || y > 84 ? page : list.call(document, x, y);
    at(-8, 10);
    expect(open(container)).toBeUndefined();
    at(3, 10);
    expect(open(container)).toBe("a");
    for (const [x, y] of [
      [-8, 10],
      [3, 10],
      [3, 90],
      [3, 80],
    ]) {
      at(x, y);
      expect(open(container)).toBe("a");
    }
    at(3, 100);
    expect(open(container)).toBeUndefined();

    // Nor under the page's own bar, once the list has scrolled beneath it.
    const rect = { left: 0, top: 0, right: 324, bottom: 84, width: 0 };
    vi.spyOn(
      container.querySelector("ul")!,
      "getBoundingClientRect",
    ).mockReturnValue(rect as DOMRect);
    at(3, 10);
    expect(open(container)).toBe("a");
    document.elementFromPoint = () => page;
    at(3, 9);
    expect(open(container)).toBeUndefined();
  });

  it("opens nothing for a finger", () => {
    const container = show();
    fireEvent.pointerMove(container.querySelector(".wd-work-row")!, {
      clientX: 50,
      clientY: 10,
      pointerType: "touch",
    });
    rest(500);
    expect(container.querySelector("[data-work-current]")).toBeNull();
  });

  it("follows the keyboard, and hands back to it when the pointer goes", () => {
    const container = show();
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      return selector === ":focus-visible" || matches.call(this, selector);
    });
    const current = () =>
      container.querySelector<HTMLElement>("[data-work-current]")?.dataset
        .workSlug;
    act(() => container.querySelectorAll<HTMLElement>("a")[2].focus());
    expect(current()).toBe("c");
    point(container, 0);
    expect(current()).toBe("a");
    away();
    expect(current()).toBe("c");
  });

  it("still marks the tile under reduced motion, and moves nothing", () => {
    media.push(REDUCED);
    const container = show();
    point(container, 1);
    rest(1000);
    expect(container.querySelector("[data-work-current]")).not.toBeNull();
    expect(container.querySelector("[data-work-dim]")).not.toBeNull();
    expect(windows(container)).toEqual([NaN, NaN, NaN]);
  });
});

describe("whatever brings the pointer onto a tile", () => {
  /** The page moves by `px` a frame, as a smooth scroll does. */
  const scroll = (container: HTMLElement, px: number, frames: number) => {
    const page = container.querySelector(`#${INDEX_SCROLL_ID}`)!;
    for (let n = 0; n < frames; n++) {
      page.scrollTop += px;
      fireEvent.scroll(page);
      rest(16);
    }
  };

  it("opens it in the slow end of a scroll, without waiting for the last pixel", () => {
    const container = show();
    scroll(container, 40, 10);
    point(container, 1);
    scroll(container, 1, 12);
    expect(open(container)).toBe("b");
  });

  it("opens nothing while the page is going past, then what it stops on", () => {
    const container = show();
    scroll(container, 20, 2);
    arrive(container, 1);
    scroll(container, 20, 60);
    expect(open(container)).toBeUndefined();
    rest(200);
    expect(open(container)).toBe("b");
  });

  it("opens it when the page brought it there and the pointer never moved", () => {
    const container = show();
    arrive(container, 2);
    expect(open(container)).toBe("c");
  });

  it("goes by the mouse on a laptop whose first input is its touch screen", () => {
    media = [WIDE];
    const container = show();
    point(container, 0);
    expect(open(container)).toBe("a");
    rest(CLIP_INTENT_MS);
    expect(container.querySelector("video")).not.toBeNull();
  });

  it("does not open under something that covers it, and does once that goes", () => {
    const container = show();
    covered = true;
    point(container, 0);
    rest(500);
    expect(open(container)).toBeUndefined();
    covered = false;
    arrive(container, 0);
    expect(open(container)).toBe("a");
  });

  it("opens it after the layout under the pointer was swapped", () => {
    const container = show();
    point(container, 1);
    act(() => {
      setIndexView("list");
      setIndexLayout("list");
    });
    expect(open(container)).toBeUndefined();
    act(() => {
      setIndexView("grid");
      setIndexLayout("grid");
    });
    arrive(container, 1);
    expect(open(container)).toBe("b");
  });

  it("leaves the keyboard its tile when the page scrolls under the pointer", () => {
    const container = show();
    point(container, 0);
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      return selector === ":focus-visible" || matches.call(this, selector);
    });
    act(() => container.querySelectorAll<HTMLElement>("a")[2].focus());
    scroll(container, 20, 5);
    arrive(container, 0);
    rest(500);
    expect(open(container)).toBe("c");
  });
});

describe("the view change", () => {
  type Leg = { keyframes: Keyframe[]; end: () => void; cancelled: boolean };
  let legs: Leg[] = [];

  beforeEach(() => {
    legs = [];
    Element.prototype.animate = function (keyframes: Keyframe[]) {
      const anim = {
        onfinish: null as null | (() => void),
        cancel: () => (leg.cancelled = true),
      };
      const leg: Leg = {
        keyframes,
        cancelled: false,
        end: () => act(() => anim.onfinish?.()),
      };
      legs.push(leg);
      return anim as unknown as Animation;
    } as unknown as Element["animate"];
  });

  const layout = () => root.dataset.indexLayout;

  it("swaps the layout after the fade out, then enters row by row", () => {
    const container = show();
    const items = () => [
      ...container.querySelectorAll<HTMLElement>("li[data-work-enter]"),
    ];
    act(() => setIndexView("list"));
    expect(layout()).toBe("grid");
    expect(items()).toHaveLength(0);
    legs[0].end();
    expect(layout()).toBe("list");
    // The view itself is let go: the rows' own entrance holds them at 0.
    expect(legs).toHaveLength(1);
    expect(legs[0].cancelled).toBe(true);
    expect(container.querySelector("[data-view-enter]")).not.toBeNull();
    expect(
      items().map((item) => item.style.getPropertyValue("--work-enter-i")),
    ).toEqual(["0", "1", "2"]);
  });

  it("is one fade each way, with no stagger, under reduced motion", () => {
    media.push(REDUCED);
    const container = show();
    act(() => setIndexView("list"));
    legs[0].end();
    expect(legs[1].keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    legs[1].end();
    expect(legs.every((leg) => leg.cancelled)).toBe(true);
    expect(container.querySelector("li[data-work-enter]")).toBeNull();
  });

  it("comes back without a swap when turned round before it", () => {
    show();
    act(() => setIndexView("list"));
    act(() => setIndexView("grid"));
    expect(legs).toHaveLength(2);
    expect(legs[0].cancelled).toBe(true);
    legs[0].end();
    expect(layout()).toBe("grid");
  });

  it("lands on the choice when the page goes mid-change", () => {
    const view = render(<IndexList entries={entries} label="Things" />, {
      wrapper: ThemeProvider,
    });
    act(() => setIndexView("list"));
    view.unmount();
    expect(layout()).toBe("list");
    setIndexLayout("list");
  });

  it("does not play where no grid can be seen", () => {
    media = [HOVER];
    show();
    act(() => setIndexView("list"));
    expect(legs).toHaveLength(0);
    expect(layout()).toBe("list");
  });
});
