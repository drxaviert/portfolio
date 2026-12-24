import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createRef } from "react";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InfiniteCanvas } from "./infinite-canvas";
import type { CanvasItem, InfiniteCanvasHandle } from "./infinite-canvas";

/**
 * Hover, breathing and keyboard focus on the mounted canvas (pf-h2p.59). Only
 * the GPU, the network and layout are faked: the frame loop, the raycast and
 * the listeners are real, and state is read from the dev-only debug snapshot.
 * Written against the code before those three moved out of the effect.
 */

vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();

  class FakeRenderer {
    domElement = document.createElement("canvas");
    outputColorSpace = "";
    toneMapping = 0;
    info = { render: { calls: 0 }, memory: { textures: 0 } };
    extensions = { has: () => true };
    capabilities = { getMaxAnisotropy: () => 1 };
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    setRenderTarget() {}
    render() {}
    initTexture() {}
    getContext() {
      return {};
    }
    dispose() {}
    forceContextLoss() {}
  }

  return { ...actual, WebGLRenderer: FakeRenderer };
});

const WIDTH = 1440;
const HEIGHT = 900;
let reducedMotion = false;

beforeEach(() => {
  reducedMotion = false;
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "performance",
      "Date",
    ],
  });
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query.includes("reduced-motion") && reducedMotion;
    },
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  // The WebGL probe, and the 2D swatch that reads the edge tint.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    getExtension: () => null,
    clearRect() {},
    fillRect() {},
    drawImage() {},
    getImageData: () => ({ data: [0, 0, 0, 255] }),
  } as never);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, WIDTH, HEIGHT),
  );
  const size = (name: string, value: number) =>
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get: () => value,
    });
  size("clientWidth", WIDTH);
  size("clientHeight", HEIGHT);
  size("offsetWidth", 100);
  size("offsetHeight", 20);
  const media = HTMLMediaElement.prototype;
  vi.spyOn(media, "play").mockResolvedValue();
  vi.spyOn(media, "pause").mockImplementation(() => {});
  vi.spyOn(media, "load").mockImplementation(() => {});
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(
    (_url, onLoad) => {
      const texture = new THREE.Texture<HTMLImageElement>();
      setTimeout(() => onLoad?.(texture), 0);
      return texture;
    },
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const name of [
    "clientWidth",
    "clientHeight",
    "offsetWidth",
    "offsetHeight",
  ]) {
    Reflect.deleteProperty(HTMLElement.prototype, name);
  }
});

const items = Array.from({ length: 12 }, (_, i) => ({
  key: `v${i}`,
  project: `project-${i}`,
  media: {
    kind: "video",
    id: `v${i}`,
    width: 1600,
    height: 1200,
    poster: { jpg: `/v${i}.jpg` },
    mp4: { url: `/v${i}.mp4` },
  },
})) as unknown as CanvasItem[];

type Proto = {
  planes: number;
  introEnded: boolean;
  hoverIndex: number;
  hoverLevel: number;
  breathActive: boolean;
  breathAmplitude: number;
  breathIdleMs: number;
  transition: string;
  scroll: { x: number; y: number };
  rects: {
    index: number;
    left: number;
    top: number;
    width: number;
    height: number;
  }[];
};

const proto = () =>
  (window as unknown as { __canvasProto: Proto }).__canvasProto;

function run(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function mount({ reduced = false } = {}) {
  reducedMotion = reduced;
  const handle = createRef<InfiniteCanvasHandle>();
  const onOpen = vi.fn();
  const canvas = (paused: boolean) => (
    <InfiniteCanvas
      ref={handle}
      items={items}
      paused={paused}
      lens={{ mode: "flat", strength: 0, boost: 0, vignette: 0 }}
      breath={{ amplitude: 0.06, periodMs: 5000 }}
      hover={{ scale: 1.08 }}
      onOpen={onOpen}
      onCanvasOpened={() => {}}
    />
  );
  const view = render(canvas(false));
  const pause = () => view.rerender(canvas(true));
  run(6000);
  const surface = view.container.querySelector<HTMLDivElement>(".cv-surface")!;
  const tag = view.container.querySelector<HTMLSpanElement>(".cv-hover-tag")!;

  return { surface, tag, handle, onOpen, pause };
}

/** Whole on-screen tiles, nearest the middle first, as their centres. */
function tiles() {
  return [...proto().rects]
    .map((r) => ({
      index: r.index,
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
    }))
    .filter((t) => t.x > 0 && t.x < WIDTH && t.y > 0 && t.y < HEIGHT)
    .sort(
      (a, b) =>
        Math.hypot(a.x - WIDTH / 2, a.y - HEIGHT / 2) -
        Math.hypot(b.x - WIDTH / 2, b.y - HEIGHT / 2),
    );
}

function pointer(
  target: Element,
  type: string,
  x: number,
  y: number,
  pointerType = "mouse",
): void {
  const event = new MouseEvent(type, {
    bubbles: type !== "pointerleave",
    clientX: x,
    clientY: y,
  });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  Object.defineProperty(event, "pointerId", { value: 1 });
  act(() => {
    target.dispatchEvent(event);
  });
}

function tagAt(tag: HTMLElement) {
  const [x, y] = tag.style.transform.match(/-?[\d.]+(?=px)/g)!.map(Number);

  return { x, y };
}

function key(target: Element, name: string, init: KeyboardEventInit = {}) {
  act(() => {
    fireEvent.keyDown(target, { key: name, ...init });
  });
}

/** Tab, then the surface takes focus: the keyboard selection appears. */
function tabTo(surface: HTMLDivElement): void {
  key(document.body, "Tab");
  act(() => {
    surface.focus();
  });
  run(400);
}

describe("canvas hover", () => {
  it("lifts at once and waits out the intent for the cursor and tag", () => {
    const { surface, tag } = mount();
    const [first] = tiles();

    pointer(surface, "pointermove", first.x, first.y);
    run(100);
    expect(proto().hoverIndex).toBe(first.index);
    expect(proto().hoverLevel).toBeGreaterThan(0);
    expect(surface.dataset.hover).toBeUndefined();
    expect(tag.dataset.visible).toBeUndefined();

    run(400);
    expect(proto().hoverLevel).toBe(1);
    expect(surface.dataset.hover).toBe("true");
    expect(tag.dataset.visible).toBe("true");
    expect(tag.textContent).not.toBe("");
    const at = tagAt(tag);
    expect(at.x).toBeCloseTo(first.x + 14, 0);
    expect(at.y).toBeCloseTo(first.y + 18, 0);
  });

  it("a fast sweep never commits a cursor or tag", () => {
    const { surface, tag } = mount();

    for (const tile of tiles().slice(0, 4)) {
      pointer(surface, "pointermove", tile.x, tile.y);
      run(64);
      expect(surface.dataset.hover).toBeUndefined();
      expect(tag.dataset.visible).toBeUndefined();
    }
  });

  it("drops everything when the pointer leaves", () => {
    const { surface, tag } = mount();
    const [first] = tiles();

    pointer(surface, "pointermove", first.x, first.y);
    run(600);
    pointer(surface, "pointerleave", -10, -10);
    run(600);

    expect(proto().hoverIndex).toBe(-1);
    expect(surface.dataset.hover).toBeUndefined();
    expect(tag.dataset.visible).toBeUndefined();
  });

  it("ignores touch pointers", () => {
    const { surface } = mount();
    const [first] = tiles();

    pointer(surface, "pointermove", first.x, first.y, "touch");
    run(400);

    expect(proto().hoverIndex).toBe(-1);
  });

  it("clamps the tag inside the surface", () => {
    const { surface, tag } = mount();
    const [first] = tiles();

    // The tag is measured when it first names a project.
    pointer(surface, "pointermove", first.x, first.y);
    run(400);
    pointer(surface, "pointermove", WIDTH - 2, HEIGHT - 2);

    expect(tagAt(tag)).toEqual({ x: WIDTH - 112, y: HEIGHT - 32 });
  });
});

describe("canvas breathing", () => {
  it("eases in only after the settled delay", () => {
    mount();

    run(4000);
    expect(proto().breathActive).toBe(true);
    expect(proto().breathAmplitude).toBe(0.06);
  });

  it("goes to rest while a key glide moves, then eases back", () => {
    const { surface } = mount();
    tabTo(surface);
    run(4000);

    key(surface, "ArrowRight");
    run(400);
    expect(proto().breathActive).toBe(false);
    expect(proto().breathAmplitude).toBeLessThan(0.01);
    expect(proto().breathIdleMs).toBe(0);

    run(5000);
    expect(proto().breathAmplitude).toBe(0.06);
  });

  it("stays at rest under reduced motion", () => {
    mount({ reduced: true });

    run(4000);
    expect(proto().breathActive).toBe(false);
    expect(proto().breathAmplitude).toBe(0);
  });
});

describe("canvas keyboard focus", () => {
  it("a Tab focus lifts the centre tile without a cursor or tag", () => {
    const { surface, tag, handle } = mount();
    const [centre] = tiles();

    tabTo(surface);

    expect(surface.dataset.tileFocus).toBe("true");
    expect(handle.current!.tileSelected()).toBe(true);
    expect(proto().hoverIndex).toBe(centre.index);
    expect(surface.dataset.hover).toBeUndefined();
    expect(tag.dataset.visible).toBeUndefined();
  });

  it("a click focus leaves the surface in continuous pan", () => {
    const { surface, handle } = mount();

    key(document.body, "Tab");
    pointer(document.body, "pointerdown", 1, 1);
    act(() => {
      surface.focus();
    });
    run(200);

    expect(surface.dataset.tileFocus).toBeUndefined();
    expect(handle.current!.tileSelected()).toBe(false);
  });

  it("arrows glide the selection to the centre and ignore repeats", () => {
    const { surface } = mount();
    tabTo(surface);
    const start = { ...proto().scroll };

    key(surface, "ArrowRight");
    run(900);
    const landed = { ...proto().scroll };
    expect(landed.x).not.toBe(start.x);
    expect(tiles()[0].x).toBeCloseTo(WIDTH / 2, 0);

    key(surface, "ArrowRight", { repeat: true });
    run(900);
    expect(proto().scroll).toEqual(landed);
  });

  it("jumps instead of gliding under reduced motion", () => {
    const { surface } = mount({ reduced: true });
    tabTo(surface);
    const start = { ...proto().scroll };

    key(surface, "ArrowDown");
    run(32);
    const jumped = { ...proto().scroll };
    expect(jumped.y).not.toBe(start.y);
    run(900);
    expect(proto().scroll).toEqual(jumped);
    expect(proto().hoverLevel).toBe(0);
  });

  it.each([
    ["Escape", (s: HTMLDivElement) => key(s, "Escape")],
    ["a pointer press", (s: HTMLDivElement) => pointer(s, "pointerdown", 1, 1)],
    ["a mouse move", (s: HTMLDivElement) => pointer(s, "pointermove", 1, 1)],
    ["a wheel", (s: HTMLDivElement) => fireEvent.wheel(s, { deltaY: 10 })],
    ["blur", (s: HTMLDivElement) => s.blur()],
  ])("%s clears the selection", (_name, clear) => {
    const { surface, handle } = mount();
    tabTo(surface);

    act(() => {
      clear(surface);
    });
    run(600);

    expect(surface.dataset.tileFocus).toBeUndefined();
    expect(handle.current!.tileSelected()).toBe(false);
  });

  it("Enter opens the selected tile; pausing drops the selection", () => {
    const { surface, onOpen, handle, pause } = mount();
    tabTo(surface);
    key(surface, "ArrowRight");
    run(900);
    const [selected] = tiles();

    key(surface, "Enter");
    run(1500);

    expect(onOpen.mock.calls[0]?.[0]).toBe(selected.index);
    // The selection outlasts the open; only the viewer pausing the canvas
    // drops it.
    expect(proto().hoverIndex).toBe(selected.index);
    pause();
    expect(surface.dataset.tileFocus).toBeUndefined();
    expect(handle.current!.tileSelected()).toBe(false);
  });
});
