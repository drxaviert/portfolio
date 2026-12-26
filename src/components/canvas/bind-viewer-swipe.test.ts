import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bindViewerSwipe, type SwipeHost } from "./bind-viewer-swipe";

const WIDTH = 400;

function pointer(
  type: string,
  x: number,
  y: number,
  init: Partial<PointerEventInit> & { at?: number } = {},
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
  });
  Object.defineProperties(event, {
    pointerId: { value: init.pointerId ?? 1 },
    pointerType: { value: init.pointerType ?? "touch" },
    isPrimary: { value: init.isPrimary ?? true },
    timeStamp: { value: init.at ?? 0 },
  });
  return event;
}

describe("the viewer's swipe gesture", () => {
  let root: HTMLElement;
  let bound: ReturnType<typeof bindViewerSwipe>;
  let state: ReturnType<SwipeHost["state"]>;
  let follows: boolean;
  let offset: number;
  const release = vi.fn();
  const step = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("innerWidth", WIDTH);
    state = "ready";
    follows = true;
    offset = 0;
    release.mockReset();
    step.mockReset();
    root = document.body.appendChild(document.createElement("div"));
    root.innerHTML = '<p id="picture"></p><button id="control"></button>';
    bound = bindViewerSwipe(root, {
      state: () => state,
      follows: () => follows,
      moving: () => false,
      offset: () => offset,
      room: () => ({ next: WIDTH, previous: WIDTH }),
      touched: () => {},
      start: () => {},
      place: (next) => {
        offset = next;
      },
      release,
      step,
    });
  });

  afterEach(() => {
    bound.dispose();
    root.remove();
    vi.unstubAllGlobals();
  });

  /** Lands at `from`, moves to `to` over 160ms and lifts. */
  function drag(
    from: [number, number],
    to: [number, number],
    { on = "#picture", pointerType = "touch" } = {},
  ) {
    const at = (i: number) =>
      [0, 1].map((axis) => from[axis] + ((to[axis] - from[axis]) * i) / 10);
    const init = { pointerType };

    root
      .querySelector(on)!
      .dispatchEvent(pointer("pointerdown", ...from, { ...init, at: 0 }));
    for (let i = 1; i <= 10; i += 1) {
      const [x, y] = at(i);
      window.dispatchEvent(
        pointer("pointermove", x, y, { ...init, at: i * 16 }),
      );
    }
    window.dispatchEvent(pointer("pointerup", ...to, { ...init, at: 170 }));
  }

  const touchMove = () => {
    const event = new Event("touchmove", { bubbles: true, cancelable: true });
    root.querySelector("#picture")!.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("steps to the next piece on a swipe left, and back on one right", () => {
    drag([300, 200], [100, 205]);
    expect(release).toHaveBeenLastCalledWith(1, expect.any(Number));

    offset = 0;
    drag([100, 200], [300, 205]);
    expect(release).toHaveBeenLastCalledWith(-1, expect.any(Number));
  });

  it("leaves vertical drags, the mouse, the edges and controls alone", () => {
    drag([200, 100], [210, 400]);
    drag([300, 200], [100, 200], { pointerType: "mouse" });
    drag([10, 200], [300, 200]);
    drag([300, 200], [100, 200], { on: "#control" });
    state = "off";
    drag([300, 200], [100, 200]);

    expect(release).not.toHaveBeenCalled();
    expect(step).not.toHaveBeenCalled();
  });

  it("drops the swipe when a second finger lands", () => {
    const picture = root.querySelector("#picture")!;
    picture.dispatchEvent(pointer("pointerdown", 300, 200, { at: 0 }));
    window.dispatchEvent(pointer("pointermove", 260, 200, { at: 16 }));
    picture.dispatchEvent(
      pointer("pointerdown", 100, 300, { pointerId: 2, isPrimary: false }),
    );

    expect(release).toHaveBeenCalledExactlyOnceWith(0, 0);
  });

  it("steps in place when nothing may follow the finger", () => {
    follows = false;
    drag([300, 200], [100, 200]);

    expect(step).toHaveBeenCalledExactlyOnceWith(1);
    expect(release).not.toHaveBeenCalled();
  });

  it("claims the touch once it is a swipe, so the next tap is a tap", () => {
    const picture = root.querySelector("#picture")!;
    picture.dispatchEvent(pointer("pointerdown", 300, 200, { at: 0 }));
    expect(touchMove()).toBe(false);

    window.dispatchEvent(pointer("pointermove", 298, 230, { at: 16 }));
    expect(touchMove()).toBe(false);

    picture.dispatchEvent(pointer("pointerdown", 300, 200, { at: 100 }));
    window.dispatchEvent(pointer("pointermove", 260, 200, { at: 116 }));
    expect(touchMove()).toBe(true);
  });

  it("keeps the click that ends a drag from the page under it", () => {
    const onClick = vi.fn();
    root.addEventListener("click", onClick);

    drag([300, 200], [100, 200]);
    root.querySelector<HTMLElement>("#picture")!.click();
    expect(onClick).not.toHaveBeenCalled();

    root.querySelector<HTMLElement>("#picture")!.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
