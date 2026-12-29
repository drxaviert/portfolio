import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { setIndexLayout, setIndexView } from "@/lib/index-view";
import { IndexList, type IndexEntry } from "./index-list";
import { CLIP_INTENT_MS } from "./tile-clip";
import { ViewSwitch } from "./view-switch";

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
      <ViewSwitch />
      <IndexList entries={entries} label="Things" />
    </ThemeProvider>,
  ).container;
}
const point = (container: HTMLElement, index: number) =>
  fireEvent.pointerMove(container.querySelectorAll(".wd-work-row")[index], {
    clientX: 10,
    clientY: 10,
  });
const rest = (ms = CLIP_INTENT_MS) =>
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
      /@media \(min-width: 1024px\) \{[\s\S]*?\n\}/,
      "",
    );
    expect(grid).toContain('html[data-index-layout="grid"]');
    expect(outside).not.toContain("data-index-layout=");
  });
});

describe("a tile's clip", () => {
  it("waits for the pointer to rest, one at a time, and is dropped after", () => {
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
    fireEvent.pointerLeave(container.querySelector(".wd-work-list-column")!);
    expect(pause).toHaveBeenCalled();
    rest(200);
    expect(videos()).toHaveLength(0);
  });

  it("stays a still until the clip has painted a frame", () => {
    const container = show();
    point(container, 0);
    rest();
    const video = container.querySelector("video")!;
    expect(video).not.toHaveAttribute("data-shown");
    fireEvent.timeUpdate(video);
    expect(video).toHaveAttribute("data-shown");
  });

  it.each([
    ["reduced motion", () => media.push(REDUCED)],
    ["a touch screen", () => (media = [WIDE])],
    ["the list", () => (root.dataset.indexView = "list")],
    ["a window under 1024", () => (media = [HOVER])],
  ])("never plays with %s", (_name, set) => {
    set();
    const container = show();
    point(container, 0);
    rest(1000);
    expect(container.querySelector("video")).toBeNull();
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
