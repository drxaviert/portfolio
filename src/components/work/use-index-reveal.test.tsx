import { act, fireEvent, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SCROLL_REVEAL } from "@/components/motion/scroll-reveal";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { setIndexLayout, setIndexView } from "@/lib/index-view";
import { tagPlaces } from "./entrance-stagger";
import { IndexList, type IndexEntry } from "./index-list";
import { INDEX_SCROLL_ID } from "./work-index-ids";

/** Rows of two, 600px apart, in a box that shows the first 1000px. */
const ROW = 600;
const HEIGHT = 1000;
const root = document.documentElement;
const entry = (slug: string): IndexEntry => ({
  slug,
  href: `/x/${slug}`,
  title: slug.toUpperCase(),
  role: "Web",
});
const six = ["a", "b", "c", "d", "e", "f"].map(entry);
let wide = true;
let frames: FrameRequestCallback[] = [];
const frame = () => act(() => frames.splice(0).forEach((run) => run(0)));

const page = (entries: IndexEntry[]) => (
  <ThemeProvider>
    <div id={INDEX_SCROLL_ID}>
      <IndexList entries={entries} label="Things" />
    </div>
  </ThemeProvider>
);

function mount(entries = six) {
  const layer = document.createElement("div");
  layer.className = "wd-expand-layer";
  layer.dataset.phase = "open";
  document.body.append(layer);
  const view = render(page(entries), { container: layer });
  tagPlaces([...layer.querySelectorAll("li")]);
  frame();

  return view;
}

const tiles = () => [
  ...document.querySelectorAll<HTMLElement>(".wd-work-tile"),
];
const marks = () => tiles().map((tile) => tile.getAttribute(SCROLL_REVEAL));

beforeEach(() => {
  wide = true;
  frames = [];
  vi.stubGlobal("CSS", { supports: () => true });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(min-width: 1024px)" && wide,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) =>
    frames.push(run),
  );
  const proto = HTMLElement.prototype;
  vi.spyOn(proto, "clientHeight", "get").mockReturnValue(HEIGHT);
  vi.spyOn(proto, "scrollHeight", "get").mockReturnValue(5000);
  vi.spyOn(proto, "offsetTop", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.matches("li")
      ? Math.floor([...this.parentElement!.children].indexOf(this) / 2) * ROW
      : 0;
  });
  vi.spyOn(proto, "offsetParent", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.matches("li")
      ? this.closest(`#${INDEX_SCROLL_ID}`)
      : this.closest("li");
  });
  root.dataset.indexView = root.dataset.indexLayout = "grid";
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  delete root.dataset.indexView;
  delete root.dataset.indexLayout;
});

const IN_TWOS = [null, null, null, null, "scrub", "scrub"];

describe("the reveal on scroll of an index page", () => {
  it("is for the tiles below the first screen, a row alike", () => {
    mount();

    expect(marks()).toEqual([null, null, null, null, "scrub", "scrub"]);
  });

  it("moves a box of its own, between the item and the link", () => {
    mount();

    for (const tile of tiles()) {
      expect(tile.parentElement!.matches("li.wd-work-row-item")).toBe(true);
      expect(tile.firstElementChild!.matches("a.wd-work-row")).toBe(true);
    }
  });

  it("takes a tile out of the entrance, so that it enters once", () => {
    mount();

    expect(
      [...document.querySelectorAll("li")].map((item) =>
        item.hasAttribute("data-work-enter"),
      ),
    ).toEqual([true, true, true, true, false, false]);
  });

  it("is for the list's rows too, in a window too narrow for a grid as well", () => {
    setIndexView("list");
    setIndexLayout("list");
    const view = mount();
    expect(marks()).toEqual(IN_TWOS);
    view.unmount();

    setIndexView("grid");
    setIndexLayout("grid");
    wide = false;
    mount();
    expect(marks()).toEqual(IN_TWOS);
  });

  it("clears the row the mouse is on, and not for a finger", () => {
    setIndexView("list");
    setIndexLayout("list");
    mount();
    const over = (index: number, pointerType: string) =>
      fireEvent.pointerOver(tiles()[index].querySelector("a")!, {
        pointerType,
      });

    over(4, "touch");
    expect(marks()).toEqual(IN_TWOS);
    over(4, "mouse");
    expect(marks()).toEqual([null, null, null, null, "clear", "scrub"]);
  });

  it("has the divider on the box that moves, so none shows over a blank row", () => {
    const css = readFileSync(
      join(process.cwd(), "src/components/work/work-list.css"),
      "utf8",
    );

    expect(css).toMatch(/\.wd-work-tile::before \{[^}]*--outline-variant/);
    expect(css).not.toContain("row-item::before");
  });

  it("follows a change of view", () => {
    mount();
    const fade = { cancel: vi.fn(), onfinish: null as (() => void) | null };
    vi.spyOn(Element.prototype, "animate").mockReturnValue(
      fade as unknown as Animation,
    );
    /** The view has faded out, and the layout is swapped. */
    const change = (view: "list" | "grid") => {
      act(() => setIndexView(view));
      act(() => fade.onfinish?.());
      expect(root.dataset.indexLayout).toBe(view);
    };

    // Seen on its way in as a tile; as a row it starts over.
    root.querySelector(`#${INDEX_SCROLL_ID}`)!.scrollTop = ROW;
    change("list");
    expect(marks()).toEqual(Array(6).fill(null));

    root.querySelector(`#${INDEX_SCROLL_ID}`)!.scrollTop = 0;
    change("grid");
    expect(marks()).toEqual(IN_TWOS);
  });

  it("has the tiles of a filter in place before they are painted", () => {
    const { rerender } = mount(six.slice(0, 2));
    expect(marks()).toEqual([null, null]);

    // No frame in between.
    rerender(page(six));
    expect(marks()).toEqual([null, null, null, null, "scrub", "scrub"]);
  });
});
