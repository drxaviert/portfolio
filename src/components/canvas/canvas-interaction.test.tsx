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

/**
 * The tile scene the renderer last drew, for mesh scale and paint order, and
 * the brightest tile of every draw so far.
 */
const drawn = vi.hoisted(() => ({
  tiles: [] as unknown[],
  peaks: [] as number[],
}));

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
    render(scene: { children: unknown[] }) {
      if (scene.children.length <= 1) return;
      drawn.tiles = scene.children;
      drawn.peaks.push(
        Math.max(
          ...(scene.children as import("three").Mesh[]).map(
            (mesh) =>
              (mesh.material as import("three").ShaderMaterial).uniforms
                .uOpacity.value as number,
          ),
        ),
      );
    }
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
let motionChanged: (event: { matches: boolean }) => void = () => {};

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
    addEventListener(_type: string, listener: typeof motionChanged) {
      if (query.includes("reduced-motion")) motionChanged = listener;
    },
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

function mount({ reduced = false, amplitude = 0.06, settleMs = 6000 } = {}) {
  reducedMotion = reduced;
  const handle = createRef<InfiniteCanvasHandle>();
  const onOpen = vi.fn();
  const canvas = (paused: boolean) => (
    <InfiniteCanvas
      ref={handle}
      items={items}
      paused={paused}
      lens={{ mode: "flat", strength: 0, boost: 0, vignette: 0 }}
      breath={{ amplitude, periodMs: 5000 }}
      hover={{ scale: 1.08 }}
      onOpen={onOpen}
      onCanvasOpened={() => {}}
    />
  );
  const view = render(canvas(false));
  const pause = () => view.rerender(canvas(true));
  const resume = () => view.rerender(canvas(false));
  run(settleMs);
  const surface = view.container.querySelector<HTMLDivElement>(".cv-surface")!;
  const tag = view.container.querySelector<HTMLSpanElement>(".cv-hover-tag")!;

  return { surface, tag, handle, onOpen, pause, resume };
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

/** Each tile's drawn scale over its resting size, and its paint order. */
function meshes() {
  return (drawn.tiles as THREE.Mesh[]).map((mesh) => ({
    scale: mesh.scale.x,
    order: mesh.renderOrder,
  }));
}

/** Close to a tile and land, as the focus viewer does after an open. */
function closeToTile(handle: InfiniteCanvasHandle, index: number): void {
  act(() => {
    handle.closeTo(index);
  });
  run(1500);
  act(() => {
    handle.landClose();
  });
}

/** Enter on the keyboard selection, as the viewer then holds the canvas. */
function openSelected(surface: HTMLDivElement): void {
  key(surface, "Enter");
  run(1500);
}

function resizeTo(width: number, height: number): void {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, width, height),
  );
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => width,
  });
  act(() => {
    window.dispatchEvent(new Event("resize"));
  });
}

describe("canvas tile interaction edges", () => {
  it("paints the lifted tile over its siblings and draws it larger", () => {
    // Without the breath, only the lift changes a tile's size.
    const { surface } = mount({ amplitude: 0 });
    const [first] = tiles();

    pointer(surface, "pointermove", first.x, first.y);
    run(600);

    const lifted = meshes().filter((mesh) => mesh.order === 1);
    expect(lifted).toHaveLength(1);
    const rest = meshes().filter((mesh) => mesh.order === 0);
    expect(lifted[0].scale).toBeGreaterThan(
      Math.max(...rest.map((mesh) => mesh.scale)),
    );
  });

  it("drops the lift while the arrow keys pan under a resting pointer", () => {
    const { surface } = mount();
    const [first] = tiles();

    pointer(surface, "pointermove", first.x, first.y);
    run(600);
    key(surface, "ArrowRight");
    run(100);

    expect(proto().hoverIndex).toBe(-1);
    expect(surface.dataset.hover).toBeUndefined();
  });

  it("a live resize while hovered rebuilds without a stale lift", () => {
    const { surface } = mount();
    const [first] = tiles();
    pointer(surface, "pointermove", first.x, first.y);
    run(600);
    const before = drawn.tiles[0];

    resizeTo(900, 700);
    // The rebuild itself takes the cursor; the next sample commits it again.
    run(32);
    expect(drawn.tiles[0]).not.toBe(before);
    expect(surface.dataset.hover).toBeUndefined();

    run(600);
    // One lifted tile if the pointer is still over one, none otherwise.
    const lifted = meshes().filter((mesh) => mesh.order === 1);
    expect(lifted).toHaveLength(proto().hoverIndex === -1 ? 0 : 1);
  });

  it("a theme change keeps the lift, cursor and selection", async () => {
    const { surface, tag } = mount();
    const [first] = tiles();
    pointer(surface, "pointermove", first.x, first.y);
    run(600);

    await act(async () => {
      document.documentElement.dataset.phase = "night";
    });
    run(100);

    expect(proto().hoverIndex).toBe(first.index);
    expect(proto().hoverLevel).toBe(1);
    expect(surface.dataset.hover).toBe("true");
    expect(tag.dataset.visible).toBe("true");

    tabTo(surface);
    await act(async () => {
      document.documentElement.dataset.phase = "day";
    });
    run(100);
    expect(surface.dataset.tileFocus).toBe("true");
    delete document.documentElement.dataset.phase;
  });

  it("unmounting while hovered stops the loop and ignores the pointer", () => {
    const { surface, tag, handle } = mount();
    const [first] = tiles();
    pointer(surface, "pointermove", first.x, first.y);
    run(100);
    const api = handle.current!;

    cleanup();
    const frames = vi.spyOn(window, "requestAnimationFrame");
    pointer(surface, "pointermove", first.x, first.y);
    run(600);

    expect(frames).not.toHaveBeenCalled();
    expect(api.tileSelected()).toBe(false);
    expect(tag.dataset.visible).toBeUndefined();
  });

  it("the exit takes the tag and cursor at once", () => {
    const { surface, tag, handle } = mount();
    const [first] = tiles();
    pointer(surface, "pointermove", first.x, first.y);
    run(600);

    act(() => {
      void handle.current!.exit();
    });

    expect(surface.dataset.hover).toBeUndefined();
    expect(tag.dataset.visible).toBeUndefined();
  });

  it("holds the breath back for the settle delay after a key glide", () => {
    const { surface } = mount();
    tabTo(surface);
    run(4000);

    key(surface, "ArrowRight");
    run(900);

    expect(proto().breathAmplitude).toBeLessThan(0.001);
  });

  it("restarts the breath from rest after a close lands", () => {
    const { surface, handle, pause, resume } = mount();
    tabTo(surface);
    run(4000);
    openSelected(surface);
    pause();
    run(100);
    closeToTile(handle.current!, tiles()[0].index);
    resume();
    run(32);

    expect(proto().transition).toBe("idle");
    expect(proto().breathAmplitude).toBeLessThan(0.001);
  });

  it("returns the tiles to rest when reduced motion turns on", () => {
    mount();
    run(4000);
    const widths = () => new Set(meshes().map((mesh) => mesh.scale));
    expect(widths().size).toBeGreaterThan(1);

    act(() => motionChanged({ matches: true }));
    run(32);

    expect(widths().size).toBe(1);
  });

  it("Escape takes the lift with the selection", () => {
    const { surface } = mount();
    tabTo(surface);

    key(surface, "Escape");
    run(600);

    expect(proto().hoverIndex).toBe(-1);
  });

  it("Escape during a glide stops the scroll where it is", () => {
    const { surface } = mount();
    tabTo(surface);
    key(surface, "ArrowRight");
    run(300);

    key(surface, "Escape");
    const stopped = { ...proto().scroll };
    run(900);

    expect(proto().scroll.x).toBeCloseTo(stopped.x, 0);
  });

  it("leaves modified arrows alone", () => {
    const { surface } = mount();
    tabTo(surface);
    const selected = proto().hoverIndex;

    for (const modifier of ["altKey", "ctrlKey", "metaKey"] as const) {
      key(surface, "ArrowRight", { [modifier]: true });
      run(900);
      expect(proto().hoverIndex).toBe(selected);
    }
  });

  it("an open takes the scroll over from a running glide", () => {
    const { surface, onOpen } = mount();
    tabTo(surface);
    key(surface, "ArrowRight");
    run(100);

    openSelected(surface);

    const index = onOpen.mock.calls[0]?.[0];
    const opened = proto().rects.find(
      (r) => r.index === index && Math.abs(r.left + r.width / 2 - 720) < 2,
    );
    expect(opened).toBeDefined();
  });

  it("paints a closing tile over every sibling", () => {
    const { surface, handle, pause } = mount();
    tabTo(surface);
    openSelected(surface);
    pause();
    run(100);

    act(() => {
      // A close the canvas flies itself keeps the loop running while paused.
      handle.current!.closeTo(tiles()[0].index, undefined, true);
    });
    run(100);

    expect(proto().transition).toBe("closing");
    expect(meshes().filter((mesh) => mesh.order === 2)).toHaveLength(1);
  });

  it("every arrow press finds a tile, over gaps and the wrap", () => {
    const { surface } = mount();
    tabTo(surface);

    for (const arrow of ["ArrowRight", "ArrowDown"]) {
      for (let press = 0; press < 8; press += 1) {
        const from = { ...proto().scroll };
        key(surface, arrow);
        run(900);
        expect(proto().scroll).not.toEqual(from);
      }
    }
  });

  it("the next keyboard focus lands on the tile the viewer closed to", () => {
    const { surface, handle, pause, resume } = mount();
    const target = tiles()[3];
    tabTo(surface);
    openSelected(surface);
    act(() => surface.blur());
    pause();
    run(100);
    closeToTile(handle.current!, target.index);
    resume();
    run(100);

    tabTo(surface);

    expect(proto().hoverIndex).toBe(target.index);
  });
});

/**
 * A resize rebuilds every plane and paints in the same task (pf-3x9.189). That
 * paint is what the browser shows, so it must carry the pose of the animation
 * it interrupts: no empty grid mid-intro, no full-strength grid mid-leave.
 */
describe("canvas resize during an animation", () => {
  /** A new layout can hand "brightest" to another tile: a hair, not a pop. */
  const RELAYOUT = 0.02;

  /** The brightest tile of each draw while the window is dragged narrower. */
  function peaksWhileDragging(): number[] {
    const from = drawn.peaks.length - 1;

    for (let step = 1; step <= 5; step += 1) {
      const before = drawn.tiles[0];
      resizeTo(WIDTH - step * 40, HEIGHT - step * 20);
      run(16);
      expect(drawn.tiles[0]).not.toBe(before);
    }

    return drawn.peaks.slice(from);
  }

  const steps = (peaks: number[]) =>
    peaks.slice(1).map((peak, i) => peak - peaks[i]);

  it.each([
    { name: "the intro", reduced: false, settleMs: 700 },
    { name: "the reduced-motion intro", reduced: true, settleMs: 100 },
  ])("keeps $name fading in", ({ reduced, settleMs }) => {
    mount({ reduced, settleMs });
    expect(proto().introEnded).toBe(false);

    const peaks = peaksWhileDragging();

    expect(peaks[0]).toBeGreaterThan(0);
    expect(peaks.at(-1)).toBeLessThan(1);
    expect(Math.min(...steps(peaks))).toBeGreaterThan(-RELAYOUT);
  });

  it.each([
    { name: "settled", settleMs: 6000 },
    { name: "mid-intro", settleMs: 900 },
  ])("keeps the exit fading out ($name)", async ({ settleMs }) => {
    const { handle } = mount({ settleMs });
    let left = false;
    act(() => {
      void handle.current!.exit()!.then(() => {
        left = true;
      });
    });
    run(200);

    const peaks = peaksWhileDragging();

    expect(Math.max(...steps(peaks))).toBeLessThan(RELAYOUT);
    expect(peaks.at(-1)).toBeGreaterThan(0);

    run(600);
    await act(async () => {});
    expect(left).toBe(true);
    expect(drawn.peaks.at(-1)).toBe(0);

    // Gone stays gone: a late resize must not bring the grid back.
    resizeTo(700, 700);
    run(32);
    expect(drawn.peaks.at(-1)).toBe(0);
  });

  it("keeps the open tile fading out when the route leaves", () => {
    const { surface, handle } = mount();
    tabTo(surface);
    openSelected(surface);
    act(() => {
      void handle.current!.fadeOpen();
    });
    run(200);

    const peaks = peaksWhileDragging();

    expect(peaks[0]).toBeLessThan(1);
    expect(Math.max(...steps(peaks))).toBeLessThan(RELAYOUT);
  });
});
