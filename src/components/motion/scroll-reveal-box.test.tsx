import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SCROLL_REVEAL } from "./scroll-reveal";
import { ScrollRevealBox } from "./scroll-reveal-box";

const HEIGHT = 1000;
/** Where each block's top is; the box shows the first 1000px. */
const TOPS: Record<string, number> = { first: 400, below: 1600 };

/** Listeners still on a target, so what a mount leaves behind is what is counted. */
function trackListeners(target: EventTarget) {
  const live = new Set<string>();
  const ids = new Map<unknown, number>();
  const key = (type: string, listener: unknown) => {
    if (!ids.has(listener)) ids.set(listener, ids.size);
    return `${type}#${ids.get(listener)}`;
  };
  const add = target.addEventListener;
  const remove = target.removeEventListener;

  vi.spyOn(target, "addEventListener").mockImplementation(function (
    this: EventTarget,
    ...args: Parameters<EventTarget["addEventListener"]>
  ) {
    live.add(key(args[0], args[1]));
    add.apply(target, args);
  });
  vi.spyOn(target, "removeEventListener").mockImplementation(function (
    this: EventTarget,
    ...args: Parameters<EventTarget["removeEventListener"]>
  ) {
    live.delete(key(args[0], args[1]));
    remove.apply(target, args);
  });

  return live;
}

class FakeObserver {
  static live = new Set<FakeObserver>();
  observe() {
    FakeObserver.live.add(this);
  }
  unobserve() {}
  disconnect() {
    FakeObserver.live.delete(this);
  }
}

let frames: FrameRequestCallback[] = [];
const frame = () => frames.splice(0).forEach((run) => run(0));
const marked = (root: ParentNode) =>
  root.querySelectorAll(`[${SCROLL_REVEAL}]`).length;

function mount(phase: string) {
  const layer = document.createElement("div");
  layer.className = "wd-expand-layer";
  layer.dataset.phase = phase;
  document.body.append(layer);
  const view = render(
    <ScrollRevealBox id="box" className="wd-reader-scroll">
      <div className="wd-prose" style={{ ["--wd-scrub-end" as string]: "30%" }}>
        <p id="first" />
        <p id="below" />
      </div>
    </ScrollRevealBox>,
    { container: layer },
  );
  frame();

  const to = async (next: string) => {
    layer.dataset.phase = next;
    await act(async () => {});
    frame();
  };

  return { ...view, layer, to, box: layer.querySelector<HTMLElement>("#box")! };
}

beforeEach(() => {
  frames = [];
  FakeObserver.live.clear();
  vi.stubGlobal("CSS", { supports: () => true });
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.stubGlobal("ResizeObserver", FakeObserver);
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) =>
    frames.push(run),
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
    HEIGHT,
  );
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(3000);
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(
    function (this: HTMLElement) {
      return TOPS[this.id] ?? 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.closest("#box");
    },
  );
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ScrollRevealBox", () => {
  it("arms as the drawer opens: only what is below the fold is on the scroll", () => {
    const { box } = mount("opening");

    expect(box.querySelector("#below")!.getAttribute(SCROLL_REVEAL)).toBe(
      "scrub",
    );
    expect(box.querySelector("#first")!.hasAttribute(SCROLL_REVEAL)).toBe(
      false,
    );
  });

  it("arms a page that loads into an open drawer", () => {
    expect(marked(mount("open").box)).toBe(1);
  });

  it("stays armed while the drawer closes, disarms once closed, and arms again", async () => {
    const { box, to } = mount("open");

    await to("closing");
    expect(marked(box)).toBe(1);

    await to("closed");
    expect(marked(box)).toBe(0);
    expect(FakeObserver.live.size).toBe(0);

    await to("opening");
    expect(marked(box)).toBe(1);
  });

  it("leaves no listener and no observer behind on unmount", async () => {
    const onWindow = trackListeners(window);
    // Closed first, so the box is tracked before anything is armed on it.
    const { box, to, unmount } = mount("closed");
    const onBox = trackListeners(box);
    expect(FakeObserver.live.size).toBe(0);

    await to("opening");
    expect(onBox.size).toBeGreaterThan(0);
    expect([...onWindow].some((name) => name.startsWith("keydown"))).toBe(true);
    expect(FakeObserver.live.size).toBeGreaterThan(0);

    unmount();
    expect([...onBox]).toEqual([]);
    expect(
      [...onWindow].filter((name) => /^(keydown|resize)/.test(name)),
    ).toEqual([]);
    expect(FakeObserver.live.size).toBe(0);
  });
});
