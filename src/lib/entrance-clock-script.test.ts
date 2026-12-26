import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ENTRANCE_CLOCK_SCRIPT,
  ENTRANCE_PRIME_NAME,
  ENTRANCE_WAIT_ATTR,
  ENTRANCE_WAIT_CEILING_MS,
  ENTRANCE_WAIT_SCRIPT,
} from "./entrance-clock-script";

const root = document.documentElement;
const wait = () => root.getAttribute(ENTRANCE_WAIT_ATTR);
const clock = () => root.dataset.entranceStart;

let frames: (() => void)[] = [];
let reduced = false;
/** Reports a frame with the primer's text in it, as the browser does. */
let show: ((name: string) => void) | null = null;

const frame = () => {
  const run = frames;
  frames = [];
  run.forEach((callback) => callback());
};
const settle = () => vi.advanceTimersByTimeAsync(0);

function observe(types: string[]) {
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      static supportedEntryTypes = types;
      constructor(
        private callback: (
          list: { getEntries: () => { identifier: string }[] },
          observer: unknown,
        ) => void,
      ) {}
      observe() {
        show = (identifier) =>
          this.callback({ getEntries: () => [{ identifier }] }, this);
      }
      disconnect() {
        show = null;
      }
    },
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  frames = [];
  reduced = false;
  show = null;
  window.history.replaceState(null, "", "/");
  document.body.innerHTML = "<main data-entrance-shipped></main>";
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) =>
    frames.push(callback),
  );
  observe(["paint", "element"]);
  Object.defineProperty(document, "getAnimations", {
    configurable: true,
    value: () => [
      {
        animationName: "horizon-drift",
        ready: Promise.resolve(),
        startTime: 1,
      },
      {
        animationName: "entrance-fade-in",
        ready: Promise.resolve(),
        startTime: 640,
      },
    ],
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "getAnimations");
  document.body.innerHTML = "";
  root.removeAttribute(ENTRANCE_WAIT_ATTR);
  delete root.dataset.entranceStart;
  window.history.replaceState(null, "", "/");
});

const head = () => window.eval(ENTRANCE_WAIT_SCRIPT);
const markup = () => window.eval(ENTRANCE_CLOCK_SCRIPT);

describe("the wait before the entrance (pf-5lp.67)", () => {
  it("paints the surface, draws the page unseen, then starts", async () => {
    head();
    expect(wait()).toBe("paint");
    markup();
    frame();
    expect(wait()).toBe("paint");
    frame();
    expect(wait()).toBe("prime");
    show!("another text");
    expect(wait()).toBe("prime");
    show!(ENTRANCE_PRIME_NAME);
    expect(wait()).toBeNull();
    await settle();
    // The animations' own start, not the moment they were let go.
    expect(clock()).toBe("640");
  });

  it("counts two frames where element timing is missing", async () => {
    observe(["paint"]);
    head();
    markup();
    frame();
    frame();
    expect(wait()).toBe("prime");
    frame();
    expect(wait()).toBe("prime");
    frame();
    await settle();
    expect(wait()).toBeNull();
    expect(clock()).toBe("640");
  });

  it("never holds longer than the ceiling, whatever does not come", async () => {
    head();
    // The rest of the markup, its script included, never arrives.
    await vi.advanceTimersByTimeAsync(ENTRANCE_WAIT_CEILING_MS - 1);
    expect(wait()).toBe("paint");
    await vi.advanceTimersByTimeAsync(1);
    expect(wait()).toBeNull();
    expect(clock()).toBe("640");
  });

  it("does not hold again when the frames come after the ceiling", async () => {
    head();
    markup();
    await vi.advanceTimersByTimeAsync(ENTRANCE_WAIT_CEILING_MS);
    frame();
    frame();
    expect(wait()).toBeNull();
  });

  it("starts at once under reduced motion and off the homepage", async () => {
    reduced = true;
    head();
    expect(wait()).toBeNull();
    markup();
    await settle();
    expect(clock()).toBe("640");

    delete root.dataset.entranceStart;
    reduced = false;
    window.history.replaceState(null, "", "/about");
    head();
    expect(wait()).toBeNull();
  });

  it("stamps nothing on a page without the entrance", async () => {
    document.body.innerHTML = "<main></main>";
    head();
    window.eval("__startEntrance()");
    await settle();
    expect(clock()).toBeUndefined();
  });

  it("starts anyway in an engine without paint observers", async () => {
    vi.stubGlobal("PerformanceObserver", undefined);
    head();
    markup();
    frame();
    frame();
    await settle();
    expect(wait()).toBeNull();
    expect(clock()).toBe("640");
  });

  it("is set in the head and taken off after the markup", () => {
    const layout = readFileSync(
      join(process.cwd(), "src/app/layout.tsx"),
      "utf8",
    );
    const at = (text: string) => layout.lastIndexOf(text);
    expect(at("__html: ENTRANCE_WAIT_SCRIPT")).toBeLessThan(at("</head>"));
    expect(at("__html: ENTRANCE_CLOCK_SCRIPT")).toBeGreaterThan(
      at("{children}"),
    );
  });
});
