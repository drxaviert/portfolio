import { act, fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SegmentHighlight,
  capsulePath,
  measureSegments,
  useSegmentBoxes,
  useSegmentHover,
  type SegmentBox,
} from "./segment-highlight";

const REDUCED = "(prefers-reduced-motion: reduce)";
const HOVER = ["(hover: hover)", "(hover: hover) and (pointer: fine)"];
const frame = { width: 200, height: 30, inset: 2, radius: Infinity };
/** Three segments, no two as wide as each other. */
const BOXES: SegmentBox[] = [
  { left: 2, right: 42 },
  { left: 44, right: 124 },
  { left: 126, right: 198 },
];

let media: string[] = [];
let frames: FrameRequestCallback[] = [];
let now = 0;

/** Runs every frame of the next `ms`. */
function play(ms: number, step = 10) {
  act(() => {
    for (const end = now + ms; now < end;) {
      now += step;
      const due = frames;
      frames = [];
      due.forEach((callback) => callback(now));
    }
  });
}

/** What a capsule paints: its two edges, from the path. */
function edges(container: HTMLElement, layer = 1): [number, number] | null {
  const d = container.querySelectorAll("path")[layer].getAttribute("d");
  const m = d?.match(/^M([\d.-]+),[\d.]+H([\d.-]+)A([\d.]+)/);

  return m ? [+m[1] - +m[3], +m[2] + +m[3]] : null;
}

function Track({
  selected,
  boxes = BOXES,
  ...rest
}: {
  selected: number;
  boxes?: SegmentBox[] | null;
  active?: boolean;
  ready?: boolean;
}) {
  const hover = useSegmentHover({ segment: "button" });

  return (
    <div
      onPointerOver={hover.onPointerOver}
      onPointerLeave={hover.onPointerLeave}
    >
      <SegmentHighlight
        boxes={boxes}
        frame={frame}
        selectedIndex={selected}
        hover={hover}
        {...rest}
      />
      {BOXES.map((_, i) => (
        <button key={i}>{i}</button>
      ))}
    </div>
  );
}

beforeEach(() => {
  media = [...HOVER];
  frames = [];
  now = 1000;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: media.includes(query),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) =>
    frames.push(callback),
  );
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {
    frames = [];
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("capsulePath", () => {
  it("is the picker's Figma silhouette at 34x28, radius 6", () => {
    expect(
      capsulePath({ left: 2, right: 36 }, { height: 32, inset: 2, radius: 6 }),
    ).toBe(
      "M8,2H30A6,6 0 0 1 36,8V24A6,6 0 0 1 30,30H8A6,6 0 0 1 2,24V8A6,6 0 0 1 8,2Z",
    );
  });

  it("caps the radius at half the height, and at half a narrow width", () => {
    expect(capsulePath({ left: 0, right: 60 }, frame)).toContain("A13,13");
    expect(capsulePath({ left: 0, right: 10 }, frame)).toContain("A5,5");
  });
});

describe("the selected capsule", () => {
  it("is placed on the selection with no travel", () => {
    const { container } = render(<Track selected={2} />);

    expect(edges(container)).toEqual([126, 198]);
    expect(frames).toHaveLength(0);
    expect(container.querySelectorAll("[data-placed]")).toHaveLength(2);
  });

  it("stretches over both segments, then closes on one of another width", () => {
    const { container, rerender } = render(<Track selected={0} />);

    rerender(<Track selected={1} />);
    play(120);
    const [left, right] = edges(container)!;
    expect(left).toBe(2);
    expect(right).toBeGreaterThan(110);

    play(400);
    expect(edges(container)).toEqual([44, 124]);
    expect(frames).toHaveLength(0);
  });

  it("turns round from what is painted", () => {
    const { container, rerender } = render(<Track selected={0} />);

    rerender(<Track selected={2} />);
    play(160);
    const before = edges(container)!;
    rerender(<Track selected={0} />);
    play(10);
    // The first frame of a flight is its start.
    expect(edges(container)).toEqual(before);

    play(400);
    expect(edges(container)).toEqual([2, 42]);
  });

  it("draws nothing until the selection is the real one, then never flies to it", () => {
    const { container, rerender } = render(
      <Track selected={0} ready={false} />,
    );
    expect(edges(container)).toBeNull();
    expect(container.querySelector("[data-placed]")).toBeNull();

    rerender(<Track selected={1} ready />);
    expect(edges(container)).toEqual([44, 124]);
    expect(frames).toHaveLength(0);
  });

  it("follows its segment without travel when that changes size, also mid-flight", () => {
    const { container, rerender } = render(<Track selected={0} />);
    const wider = [BOXES[0], { left: 44, right: 130 }, BOXES[2]];

    rerender(<Track selected={1} />);
    play(60);
    rerender(<Track selected={1} boxes={wider} />);
    expect(edges(container)).toEqual([44, 130]);
    play(400);
    expect(edges(container)).toEqual([44, 130]);
  });

  it("clears when the track goes, and is placed afresh when it is back", () => {
    const { container, rerender } = render(<Track selected={0} />);

    rerender(<Track selected={1} />);
    play(60);
    rerender(<Track selected={1} boxes={null} />);
    expect(edges(container)).toBeNull();
    expect(container.querySelector("[data-placed]")).toBeNull();

    rerender(<Track selected={2} />);
    expect(edges(container)).toEqual([126, 198]);
    expect(frames).toHaveLength(0);
  });

  it("jumps under reduced motion and in a hidden track", () => {
    const { container, rerender } = render(
      <Track selected={0} active={false} />,
    );
    rerender(<Track selected={1} active={false} />);
    expect(edges(container)).toEqual([44, 124]);

    media.push(REDUCED);
    rerender(<Track selected={2} />);
    expect(edges(container)).toEqual([126, 198]);
    expect(frames).toHaveLength(0);
  });
});

describe("the hover capsule", () => {
  const over = (container: HTMLElement, i: number) =>
    fireEvent.pointerOver(container.querySelectorAll("button")[i]);
  const shown = (container: HTMLElement) =>
    container
      .querySelector(".shape-layer--hover")!
      .classList.contains("is-visible");

  it("appears under the pointer, stretches between segments, leaves the selection alone", () => {
    const { container } = render(<Track selected={0} />);

    over(container, 1);
    expect(shown(container)).toBe(true);
    expect(edges(container, 0)).toEqual([44, 124]);

    over(container, 2);
    play(120);
    expect(edges(container, 0)![0]).toBe(44);
    expect(edges(container, 0)![1]).toBeGreaterThan(180);
    play(400);
    expect(edges(container, 0)).toEqual([126, 198]);
    expect(edges(container, 1)).toEqual([2, 42]);

    fireEvent.pointerLeave(container.firstElementChild!);
    expect(shown(container)).toBe(false);
  });

  it("never shows on touch", () => {
    media = [];
    const { container } = render(<Track selected={0} />);

    over(container, 1);
    expect(shown(container)).toBe(false);
  });
});

describe("measureSegments", () => {
  /** A 100px track (1px border) painted at `scale`, 40px in from the left. */
  function build(scale: number, pressed = 1) {
    const track = document.createElement("div");
    track.style.cssText = "width:100px;height:32px;border:1px solid";
    const at = (left: number, width: number, own = 1) => {
      const center = 40 + (left + width / 2) * scale;
      const w = width * scale * own;
      return {
        left: center - w / 2,
        right: center + w / 2,
        width: w,
      } as DOMRect;
    };
    track.getBoundingClientRect = () => at(0, 100);
    [
      [3, 40.5, pressed],
      [45.5, 51.5, 1],
    ].forEach(([left, width, own]) => {
      const node = document.createElement("button");
      node.style.width = `${width}px`;
      node.getBoundingClientRect = () => at(left, width, own);
      track.append(node);
    });
    document.body.append(track);

    return track;
  }

  it.each([
    ["at rest", 1, 1],
    ["zoomed or scaled by an ancestor", 0.89, 1],
    ["while a segment is pressed", 1, 0.97],
  ])("reads the layout box, %s", (_, scale, pressed) => {
    const read = measureSegments(build(scale, pressed), "button")!;

    expect(read.width).toBe(98);
    expect(read.height).toBe(30);
    [2, 42.5, 44.5, 96].forEach((edge, i) => {
      const box = read.boxes[i >> 1];
      expect(i % 2 ? box.right : box.left).toBeCloseTo(edge, 6);
    });
  });

  it("is null for a track that is not displayed", () => {
    const track = document.createElement("div");
    expect(measureSegments(track, "button")).toBeNull();
  });
});

describe("useSegmentBoxes", () => {
  it("reads after layout only, and keeps its result while nothing moved", () => {
    let notify = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          notify = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    let width = 100;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ left: 0, right: width, width }) as DOMRect,
    );
    const seen: unknown[] = [];

    function Probe({ w }: { w: number }) {
      const ref = useRef<HTMLDivElement>(null);
      seen.push(useSegmentBoxes(ref, "button", 1));

      return (
        <div ref={ref} style={{ width: w, height: 30 }}>
          <button style={{ width: w }} />
        </div>
      );
    }

    const { rerender } = render(<Probe w={100} />);
    expect(seen).toEqual([null]);

    act(() => notify());
    act(() => notify());
    expect(seen.at(-1)).toEqual({
      boxes: [{ left: 0, right: 100 }],
      width: 100,
      height: 30,
    });
    expect(new Set(seen).size).toBe(2);

    width = 120;
    rerender(<Probe w={120} />);
    act(() => notify());
    expect(seen.at(-1)).toMatchObject({ boxes: [{ left: 0, right: 120 }] });
  });
});
