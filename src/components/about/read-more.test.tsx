import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReadMore } from "./read-more";

let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 0;
/** What the panel's getAnimations() reports: its height transition, or none. */
let running: unknown[] = [];

function frame() {
  const run = frames;
  frames = new Map();
  act(() => run.forEach((cb) => cb(0)));
}

beforeEach(() => {
  frames = new Map();
  running = [{}];
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    nextFrame += 1;
    frames.set(nextFrame, cb);
    return nextFrame;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  Object.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value: () => running,
  });
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "getAnimations");
  vi.unstubAllGlobals();
});

function setup() {
  render(
    <ReadMore label="If you're interested">
      <p>The long story</p>
    </ReadMore>,
  );
  const root = document.querySelector<HTMLElement>(".read-more")!;
  const panel = root.querySelector<HTMLElement>(".read-more__panel")!;
  const state = () =>
    ["open", "moving", "settled", "revealed"].filter(
      (name) => name in root.dataset,
    );

  return {
    panel,
    state,
    click: () => fireEvent.click(screen.getByRole("button")),
    end: () => {
      running = [];
      fireEvent.transitionEnd(panel);
      running = [{}];
    },
  };
}

describe("ReadMore's moving edge", () => {
  it("is on from the click to the end of the panel's transition, both ways", () => {
    const { state, click, end } = setup();
    expect(state()).toEqual([]);

    click();
    frame();
    frame();
    expect(state()).toEqual(["open", "moving", "revealed"]);
    end();
    expect(state()).toEqual(["open", "settled", "revealed"]);

    click();
    expect(state()).toEqual(["moving"]);
    end();
    expect(state()).toEqual([]);
  });

  it("stays on through a reversal, whatever the old transition reports", () => {
    const { panel, state, click, end } = setup();
    click();
    frame();
    frame();
    click();
    // The first transition's end lands after the click that reversed it.
    fireEvent.transitionEnd(panel);
    expect(state()).toEqual(["moving"]);
    click();
    expect(state()).toContain("moving");
    end();
    expect(state()).toContain("settled");
  });

  it("goes off by itself when no transition runs (reduced motion)", () => {
    const { state, click } = setup();
    running = [];
    click();
    frame();
    frame();
    expect(state()).toEqual(["open", "settled", "revealed"]);
  });

  it("brings the copy back after two clicks before React has drawn", () => {
    const { state, click, end } = setup();
    click();
    frame();
    frame();
    end();
    act(() => {
      screen.getByRole("button").click();
      screen.getByRole("button").click();
    });
    frame();
    frame();
    expect(state()).toContain("revealed");
  });
});
