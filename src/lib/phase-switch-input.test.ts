import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installPhaseSwitchInput } from "@/lib/phase-switch-input";
import { applyMode, getCurrentMode, whenPhaseSwitchEnds } from "@/lib/theme";

type FakeTransition = {
  callback: () => Promise<void>;
  skipTransition: ReturnType<typeof vi.fn>;
  finish: () => void;
};

const NOON = new Date(2026, 0, 1, 12, 0, 0);

/** A view-transition API that records transitions and settles on demand. */
function installViewTransitions(): FakeTransition[] {
  const transitions: FakeTransition[] = [];

  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: (callback: () => Promise<void>) => {
      let finish = () => {};
      const finished = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const entry: FakeTransition = {
        callback,
        skipTransition: vi.fn(() => finish()),
        finish,
      };

      transitions.push(entry);

      return {
        finished,
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
        skipTransition: entry.skipTransition,
      };
    },
  });

  return transitions;
}

function resetDocument() {
  const root = document.documentElement;

  delete root.dataset.mode;
  delete root.dataset.phase;
  delete root.dataset.dayPhase;
  delete root.dataset.phaseSwitching;
  root.classList.remove("dark");
  window.localStorage.clear();
}

/** jsdom has no hit testing and no PointerEvent; give the router both. */
function stubElementFromPoint(element: Element | null) {
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => element,
  });
}

beforeEach(() => {
  resetDocument();
  vi.stubGlobal("PointerEvent", MouseEvent);
});

afterEach(() => {
  Reflect.deleteProperty(document, "startViewTransition");
  Reflect.deleteProperty(document, "elementFromPoint");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetDocument();
});

describe("pending theme state", () => {
  it("ends on A after A -> B -> A inside one frame", async () => {
    const transitions = installViewTransitions();

    applyMode("day", NOON, "click", "clock");
    await vi.waitFor(() => expect(transitions).toHaveLength(1));
    await transitions[0].callback();
    transitions[0].finish();
    await Promise.resolve();

    // Same task: nothing has been written yet when the reverse arrives.
    applyMode("night", NOON, "click", "clock");
    applyMode("day", NOON, "click", "clock");

    await vi.waitFor(() => expect(transitions).toHaveLength(2));
    await transitions[1].callback();

    expect(document.documentElement.dataset.mode).toBe("day");
    expect(document.documentElement.dataset.phase).toBe("day");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(getCurrentMode()).toBe("day");
  });

  it("reads a queued pick before the attributes catch up", async () => {
    const transitions = installViewTransitions();

    applyMode("day", NOON, "click", "clock");
    await vi.waitFor(() => expect(transitions).toHaveLength(1));
    await transitions[0].callback();

    applyMode("night", NOON, "click", "clock");

    expect(document.documentElement.dataset.mode).toBe("day");
    expect(getCurrentMode()).toBe("night");

    await vi.waitFor(() => expect(transitions).toHaveLength(2));
    await transitions[1].callback();

    expect(document.documentElement.dataset.mode).toBe("night");
  });

  it("applies an instant switch at once without a transition", () => {
    const transitions = installViewTransitions();

    applyMode("day", NOON, "click", "clock");

    return vi
      .waitFor(() => expect(transitions).toHaveLength(1))
      .then(async () => {
        await transitions[0].callback();
        transitions[0].finish();
        await Promise.resolve();

        applyMode("night", NOON, "instant", "clock");

        // Applied in the microtask flush, with no second transition and no
        // crossfade marker.
        return Promise.resolve().then(() => {
          expect(transitions).toHaveLength(1);
          expect(document.documentElement.dataset.mode).toBe("night");
          expect(
            document.documentElement.dataset.phaseSwitching,
          ).toBeUndefined();
        });
      });
  });
});

describe("whenPhaseSwitchEnds", () => {
  it("does nothing when no crossfade is running", () => {
    const callback = vi.fn();

    whenPhaseSwitchEnds(callback);

    expect(callback).not.toHaveBeenCalled();
  });

  it("runs after the crossfade ends and hit testing returns", async () => {
    const frames: FrameRequestCallback[] = [];

    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frames.push(cb);

      return frames.length;
    });

    const transitions = installViewTransitions();
    const callback = vi.fn();

    applyMode("day", NOON, "click", "clock");
    await vi.waitFor(() => expect(transitions).toHaveLength(1));
    await transitions[0].callback();

    whenPhaseSwitchEnds(callback);
    expect(callback).not.toHaveBeenCalled();

    transitions[0].finish();
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(0));

    for (let round = 0; round < 3; round += 1) {
      for (const frame of frames.splice(0)) frame(0);
    }

    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe("phase switch input", () => {
  /** A press in a crossfade lands on <html> in Chrome; build that event. */
  function press(
    type: "pointerdown" | "mousedown" | "click",
    init: MouseEventInit = {},
  ) {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: 10,
      clientY: 10,
      button: 0,
      ...init,
    });

    document.documentElement.dispatchEvent(event);

    return event;
  }

  async function startCrossfade() {
    const transitions = installViewTransitions();

    applyMode("night", NOON, "click", "clock");
    await vi.waitFor(() => expect(transitions).toHaveLength(1));
    await transitions[0].callback();

    return transitions[0];
  }

  it("ends the crossfade and hands the press and click to the real element", async () => {
    const transition = await startCrossfade();
    const button = document.createElement("button");
    const seen: string[] = [];

    document.body.append(button);
    for (const name of ["pointerdown", "mousedown", "click"]) {
      button.addEventListener(name, () => seen.push(name));
    }

    const onHtml = vi.fn();

    document.documentElement.addEventListener("click", onHtml);
    stubElementFromPoint(button);

    const stop = installPhaseSwitchInput();

    press("pointerdown");
    press("mousedown");
    press("click");

    expect(transition.skipTransition).toHaveBeenCalledTimes(1);
    expect(seen).toEqual(["pointerdown", "mousedown", "click"]);
    // The browser's own copies are stopped at the window: <html> only sees the
    // one click that bubbles up from the button, never a second one.
    expect(onHtml).toHaveBeenCalledTimes(1);

    stop();
    button.remove();
  });

  it("lets a dropped press select nothing on <html> either (pf-h2p.80)", async () => {
    await startCrossfade();
    const button = document.createElement("button");
    document.body.append(button);
    button.addEventListener("mousedown", (event) => event.preventDefault());
    stubElementFromPoint(button);
    const stop = installPhaseSwitchInput();

    press("pointerdown");
    expect(press("mousedown").defaultPrevented).toBe(true);
    expect(button).not.toHaveFocus();

    stop();
    button.remove();
  });

  it("leaves a press alone when no crossfade is running", () => {
    const button = document.createElement("button");
    document.body.append(button);
    stubElementFromPoint(button);

    const stop = installPhaseSwitchInput();
    const onClick = vi.fn();

    document.documentElement.addEventListener("click", onClick);
    press("pointerdown");
    press("click");

    expect(onClick).toHaveBeenCalledTimes(1);

    stop();
    button.remove();
  });

  it("does not re-route a non-primary button", async () => {
    const transition = await startCrossfade();
    const stop = installPhaseSwitchInput();

    stubElementFromPoint(document.body);
    press("pointerdown", { button: 1 });

    expect(transition.skipTransition).not.toHaveBeenCalled();

    stop();
  });
});
